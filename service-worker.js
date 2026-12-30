const TK_CACHE = 'tradekeep-v11';
const TK_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './assets/tradekeep-logo.svg'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(TK_CACHE).then(function (c) { return c.addAll(TK_SHELL).catch(function () {}); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== TK_CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request).then(function (cached) {
      const fresh = fetch(e.request).then(function (res) {
        if (res && res.status === 200) {
          const cp = res.clone();
          caches.open(TK_CACHE).then(function (c) { c.put(e.request, cp); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || fresh;
    })
  );
});
