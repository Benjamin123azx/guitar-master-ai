/* Service worker: gör att appen startar utan nät efter första besöket.
   Sidor och filer: nätet först, sparad kopia om nätet saknas. API-anrop cachas aldrig. */
const CACHE = 'gma-v2';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png']))); self.skipWaiting() });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)) }
    return r;
  }).catch(async () => (await caches.match(e.request)) ?? (e.request.mode === 'navigate' ? caches.match('/') : Response.error())));
});
