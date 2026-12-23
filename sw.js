// Erst Netz, dann Speicher: online immer aktuell, offline der letzte bekannte Stand.
const CACHE = 'newearth-v1';
const FILES = ['./', 'index.html', 'assets/style.css', 'assets/app.js', 'assets/icon.svg',
  'assets/fonts/barlow-latin-400-normal.woff2', 'assets/fonts/barlow-latin-600-normal.woff2', 'assets/fonts/barlow-semi-condensed-latin-700-normal.woff2',
  ...['actors', 'tasks', 'evidence', 'gaps', 'commitments', 'status'].map(n => `data/${n}.json`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('newearth-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
