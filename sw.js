// Service worker de Alisson & Emily v3
// - Archivos de la app: "primero la red" (si hay internet trae lo más nuevo; si tarda mucho o no hay, usa la copia guardada).
// - Firebase y fuentes (gstatic / Google Fonts): se guardan la primera vez y se usan sin internet.
const CACHE = 'ae-cache-v3';
const EXT = 'ae-ext-v1';
const EXT_HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE);
      await Promise.all(['index.html', './', 'manifest.json', 'sw.js'].map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    } catch (err) {}
    // Firebase (código): guardarlo desde la instalación para poder abrir sin internet
    try {
      const x = await caches.open(EXT);
      await Promise.all([
        'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js',
        'https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js',
        'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js'
      ].map((u) => fetch(u).then((r) => { if (r && r.ok) return x.put(u, r); }).catch(() => {})));
    } catch (err) {}
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k !== EXT).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firebase (código) y fuentes: usar la copia guardada y refrescarla en segundo plano
  if (EXT_HOSTS.indexOf(url.hostname) >= 0) {
    e.respondWith((async () => {
      const c = await caches.open(EXT);
      const hit = await c.match(req);
      const red = fetch(req).then((r) => {
        if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => {});
        return r;
      }).catch(() => null);
      if (hit) { e.waitUntil(red); return hit; }
      const r = await red;
      return r || Response.error();
    })());
    return;
  }

  // Solo los archivos de la propia app (datos de Firebase van directo a internet)
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const guardada = await caches.match(req, { ignoreSearch: true });
    try {
      const espera = guardada ? (req.mode === 'navigate' ? 3500 : 8000) : 30000;
      const fresh = await Promise.race([
        fetch(req, { cache: 'no-store' }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('lento')), espera))
      ]);
      if (fresh && fresh.ok) {
        const copia = fresh.clone();
        caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
      }
      return fresh;
    } catch (err) {
      // Sin internet (o muy lento): usar la última copia guardada
      if (guardada) return guardada;
      if (req.mode === 'navigate') {
        const inicio = (await caches.match('index.html', { ignoreSearch: true })) || (await caches.match('./', { ignoreSearch: true })) || (await caches.match(self.registration.scope, { ignoreSearch: true }));
        if (inicio) return inicio;
      }
      throw err;
    }
  })());
});
