// Service worker de CasasCuba: guarda la interfaz para abrirla con poca o nula conexión.
// Los datos de propiedades vienen de Supabase (otro origen) y NO se guardan aquí.
const VERSION = 'casascuba-v35';
const SHELL = ['/', '/css/app.css', '/js/shared.js', '/js/catalogo.js', '/js/pwa.js', '/img/icono-192.png', '/img/logo.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Solo recursos del mismo sitio. Nunca el panel de administración ni la configuración dinámica.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/admin') || url.pathname === '/config.js') return;

  if (req.mode === 'navigate') {
    // Páginas: primero la red; si no hay conexión, la última copia guardada.
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('/')))
    );
    return;
  }

  // Estáticos (CSS, JS, imágenes): primero la red para ver los cambios al momento; sin conexión, la copia guardada.
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') caches.open(VERSION).then((c) => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match(req))
  );
});
