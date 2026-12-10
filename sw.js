// 台灣小孩冒險家：離線快取
// 改版時把 VERSION 加 1，舊快取就會被清掉
const VERSION = 'tka-109';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'vendor/hanzi-writer.min.js', 'vendor/three.min.js', 'vendor/GLTFLoader.js', 'pet3d.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png', ...[...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ'].map(c => 'vendor/zhuyin/' + encodeURIComponent(c) + '.json')];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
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
  // 語音、模型、圖片、筆順資料、字型：用過就存起來，下次離線也能用
  const cacheable = url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.hostname === 'cdn.jsdelivr.net';
  if (!cacheable) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  })));
});
