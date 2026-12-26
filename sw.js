// 台灣小孩冒險家：離線快取
// 改版時把 VERSION 加 1，舊快取就會被清掉
const VERSION = 'tka-197';
// 語音檔網址帶內容雜湊（?h=…），聲音重做網址就會變，所以放在不隨改版清掉的快取：
// 改版後孩子不用重新下載，離線也還有聲音
const MEDIA = 'tka-media-1';
// 圖片、3D 模型、房間、故事、課本資料、字型、筆順：也放在不隨改版清掉的快取。
// 這些網址沒有版本號，所以「先給快取的、背景再去抓新的」：離線馬上有圖，上線時自動換新
const ASSET = 'tka-asset-1';
const KEEP = [VERSION, MEDIA, ASSET];
const fresh = new Set();  // 這次已經在背景更新過的網址，不重複抓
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

async function assetResp(req) {
  const c = await caches.open(ASSET);
  const hit = (await c.match(req)) || (await caches.match(req));
  const get = () => fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; });
  if (hit) {
    if (!fresh.has(req.url)) { fresh.add(req.url); get().catch(() => {}); }
    return hit;
  }
  fresh.add(req.url);
  return get();
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // 舊版快取裡的圖片、模型、資料先搬到 ASSET，再刪掉舊版（程式碼不搬，要用新版的）
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !KEEP.includes(k)).map(async k => {
    try {
      const old = await caches.open(k), dst = await caches.open(ASSET);
      for (const r of await old.keys()) {
        const u = new URL(r.url);
        if (u.origin === location.origin && !/\/(emoji|models|rooms|img|stories|data|icons)\//.test(u.pathname)) continue;
        if (!(await dst.match(r))) { const res = await old.match(r); if (res) await dst.put(r, res); }
      }
    } catch (err) {}
    return caches.delete(k);
  }))).then(() => self.clients.claim()));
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
    const store = /\/(data|stories|voice|emoji|models|rooms|img|vendor)\//.test(url.pathname) || /offline\.json$/.test(url.pathname) ? ASSET : VERSION;
    e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(store).then(c => c.put(req, copy)); } return r; }).catch(() => caches.match(req, { ignoreSearch: true })));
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
  e.respondWith(assetResp(req));
});
