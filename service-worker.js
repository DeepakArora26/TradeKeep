const TK_CACHE = 'tradekeep-v13';
const TK_SHELL = [
  './',
  './index.html',
  './styles.css?v=13',
  './app.js?v=13',
  './manifest.webmanifest?v=13',
  './assets/tradekeep-logo.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(TK_CACHE)
      .then(function (c) { return c.addAll(TK_SHELL).catch(function () {}); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== TK_CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Network-first for HTML/CSS/JS so updates ALWAYS appear on the FIRST refresh!
// Falls back cleanly to cache when offline.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  const isShell = e.request.mode === 'navigate' || /\.(?:html|js|css|webmanifest)$/i.test(url.pathname);
  if (isShell) {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' })
        .then(function (res) {
          if (res && res.status === 200) {
            const cp = res.clone();
            caches.open(TK_CACHE).then(function (c) { c.put(e.request, cp); });
          }
          return res;
        })
        .catch(function () {
          return caches.match(e.request, { ignoreSearch: true })
            .then(function (c) { return c || caches.match('./index.html'); });
        })
    );
    return;
  }

  // Static images/icons: cache-first with background refresh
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
