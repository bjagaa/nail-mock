// Offline cache for the Nail Mock app.
// Change VERSION whenever you upload a new index.html so devices pick up the update.
const VERSION = 'nail-mock-v3';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const NETWORK_WAIT_MS = 4000; // on slow Wi-Fi, give up and use the saved copy after 4 seconds

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Fetch from the network, but give up after NETWORK_WAIT_MS.
function fetchWithTimeout(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_WAIT_MS);
    fetch(req).then(res => { clearTimeout(timer); resolve(res); }, err => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // The app page: try for an update first, but ONLY save a good answer (status 200).
  // If GitHub is down, returns an error page, or there is no internet, open the saved copy.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const saved = await cache.match('./index.html');
      try {
        const res = await fetchWithTimeout(req);
        if (res.ok) { cache.put('./index.html', res.clone()); return res; }
        return saved || res;
      } catch (err) {
        return saved || Response.error();
      }
    })());
    return;
  }

  // Icons and other files: use the saved copy; only save good answers from the network.
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && new URL(req.url).origin === self.location.origin) {
      (await caches.open(VERSION)).put(req, res.clone());
    }
    return res;
  })());
});
