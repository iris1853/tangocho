// オフライン用キャッシュ。アプリを更新したら VERSION の数字を上げる。
const VERSION = 'v10';
const CACHE = 'tangocho-' + VERSION;
const FILES = ['./', './index.html', './jszip.min.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// キャッシュ優先。通信できるときは裏で最新版を取りに行く。
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 画面（HTML）は通信できるときは常に最新版を取りに行き、だめならキャッシュを使う
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req, { cache: 'no-store' }), new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), 4000))]);
        if (res && res.ok) { cache.put('./index.html', res.clone()); return res; }
        throw new Error('bad');
      } catch {
        return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }
  // それ以外はキャッシュ優先。通信できるときは裏で最新版を取りに行く。
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    return res || cache.match('./index.html');
  }));
});
