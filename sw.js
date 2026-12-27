// Keeps the app shell available offline; stations and streams always go to the network.
const CACHE = 'radio-33', SHELL = ['./', 'style.css', 'lang.js', 'song.js', 'app.js', 'cast.js', 'map.js', 'flags.js', 'qr.js', 'sync.js', 'geo.js', 'vendor.js', 'manifest.webmanifest', 'manifest-en.webmanifest', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('radio-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('/voice/')) return;   // recorded names: the browser's own cache is enough
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request)));
});
