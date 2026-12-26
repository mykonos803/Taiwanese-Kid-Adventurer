// 台灣小孩冒險家：離線快取
// 改版時把 VERSION 加 1，舊快取就會被清掉
const VERSION = 'tka-187';
// 語音檔網址帶內容雜湊（?h=…），聲音重做網址就會變，所以放在不隨改版清掉的快取：
// 改版後孩子不用重新下載，離線也還有聲音
const MEDIA = 'tka-media-1';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'vendor/hanzi-writer.min.js', 'vendor/three.min.js', 'vendor/GLTFLoader.js', 'pet3d.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png', ...[...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ'].map(c => 'vendor/zhuyin/' + encodeURIComponent(c) + '.json')];

// 音檔：iPad 播放 <audio> 會用 Range 只要一段（回 206），206 存不進快取。
// 所以一律下載完整檔存起來，再依 Range 切出要的那段回傳；離線時也照樣能播
async function mediaResp(req) {
  const c = await caches.open(MEDIA), key = req.url;
  let full = await c.match(key);
  if (!full) {
    let r;
    try { r = await fetch(key, { credentials: 'same-origin' }); } catch (err) { return Response.error(); }
    if (!r.ok) return r;
    await c.put(key, r.clone());
    full = r;
  }
  const range = req.headers.get('range');
  if (!range) return full;
  const buf = await full.arrayBuffer(), n = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let a = 0, b = n - 1;
  if (m) {
    if (m[1] === '' && m[2] !== '') { a = Math.max(0, n - +m[2]); }
    else { a = +m[1] || 0; if (m[2] !== '') b = Math.min(n - 1, +m[2]); }
  }
  if (a >= n) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(buf.slice(a, b + 1), { status: 206, headers: {
    'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg',
    'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== MEDIA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 首頁：先拿網路上的新版，沒網路才用快取
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put('index.html', copy)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  // 程式和資料（同網站的 js / json / css）：先拿網路上的新版，避免新舊版本混用；沒網路才用快取
  // 語音清單（voice/…/manifest.json）也要拿最新的，不然重做過的聲音會一直找到舊檔
  if (url.origin === location.origin && (/\.json$/.test(url.pathname) || !/\/(voice|models)\//.test(url.pathname)) && !/\.(png|jpg|webp|mp3|glb)$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return r; }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  // 有雜湊的語音：存在 MEDIA，改版不會被清掉
  if (url.origin === location.origin && /\/voice\/.*\.mp3$/.test(url.pathname) && url.searchParams.has('h')) {
    e.respondWith(mediaResp(req));
    return;
  }
  // 語音、模型、圖片、筆順資料、字型：用過就存起來，下次離線也能用
  const cacheable = url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.hostname === 'cdn.jsdelivr.net';
  if (!cacheable) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  })));
});
