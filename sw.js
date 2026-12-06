// Case Log offline support: keeps the app's own files on the device.
// Patient records are never cached here; they live in the app's IndexedDB.
const VERSION = 'v3';
const CACHE = 'case-log-' + VERSION;
const SHELL = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './jsqr.min.js', './qrcode.min.js'];
const OFFLINE = () => new Response('Case Log is offline and has not been opened online yet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('case-log-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Newest version when online (checked with the server every time), saved copy when offline or slow.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => { if (res && res.ok) cache.put('./', res.clone()); return res; });
      event.waitUntil(net.catch(() => null));
      try {
        const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]);
        if (res && res.ok) return res;
      } catch (e) { /* offline or slow: use the saved copy */ }
      const cached = await cache.match('./');
      if (cached) return cached;
      return net.catch(OFFLINE);
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
