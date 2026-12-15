// Service worker sencillo: guarda en caché todo lo que se descarga para que
// la app (incluido el modelo de pose) funcione sin internet en la bolera.
const CACHE = 'strike-coach-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const esPagina = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Páginas: primero la red (para recibir versiones nuevas), luego caché.
    if (esPagina) {
      try { const r = await fetch(req); cache.put(req, r.clone()); return r; }
      catch { return (await cache.match(req)) || (await cache.match('./')) || Response.error(); }
    }
    const guardada = await cache.match(req);
    if (guardada) return guardada;
    const r = await fetch(req);
    if (r.ok) cache.put(req, r.clone());
    return r;
  })());
});
