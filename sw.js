// Service Worker de ProgFundamentos (offline-first)
const VERSION = 'v4';
const ESTATICOS = `progfundamentos-estaticos-${VERSION}`;
const PAGINAS = `progfundamentos-paginas-${VERSION}`;   // HTML con datos de sesión
const ESPERA_RED_MS = 4000;

const BASE = '/AppCurso';
const MOTOR = `${BASE}/cursos/PrimerG`;
const PRECARGA = [
  `${BASE}/manifest.json`,
  `${BASE}/home.css`,
  `${BASE}/home.js`,
  `${BASE}/estilos/estado-red.css`,
  `${BASE}/scripts/estado-red.js`,
  ...['icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png']
    .map((f) => `${BASE}/imagenes/iconos/${f}`),
  `${MOTOR}/mapa1.css`,
  `${MOTOR}/mapa1.js`,
  ...['motor.css', 'app.js', 'retos.js', 'progreso.js', 'audio.js', 'dom.js', 'pwa.js']
    .map((f) => `${MOTOR}/motor/${f}`),
  ...['three.min.js', 'CSS2DRenderer.js', 'OrbitControls.js']
    .map((f) => `${BASE}/librerias/${f}`),
];
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(ESTATICOS).then((cache) => Promise.all(
      PRECARGA.map((url) => cache.add(url)
        .catch((err) => console.warn('[SW] No se pudo precargar:', url, err)))
    ))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(nombres
        .filter((n) => n.startsWith('progfundamentos-') && n !== ESTATICOS && n !== PAGINAS)
        .map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

const esPagina = (url) => url.pathname.endsWith('.php') || url.pathname === `${BASE}/`;
// Autenticación: el service worker no la intercepta ni la guarda jamás.
const esAcceso = (url) => /\/login(\/|$)/i.test(url.pathname) || /\/(logueo|logout)\.php$/i.test(url.pathname);
const cambiaSesion = (url) => /\/(logueo|logout)\.php$/i.test(url.pathname);
const sePuedeGuardar = (url) => !esAcceso(url) && !/\/Navegaciones\/registro\//.test(url.pathname);

// Aumenta al cambiar de sesión: descarta respuestas pedidas por el usuario anterior.
let generacion = 0;

function borrarPrivado() {
  generacion++;
  return caches.delete(PAGINAS);
}

async function guardar(nombreCache, clave, res, pedidaEn) {
  if (nombreCache === PAGINAS && pedidaEn !== generacion) return;
  const cache = await caches.open(nombreCache);
  await cache.put(clave, res);
}

// La página pide dejar copia de las pantallas que aún no se han visitado.
self.addEventListener('message', (event) => {
  if (event.data?.tipo !== 'precargar') return;
  event.waitUntil(Promise.all(event.data.urls.map(async (ruta) => {
    try {
      const url = new URL(ruta, self.location.origin);
      if (url.origin !== self.location.origin || !sePuedeGuardar(url)) return;
      const pedidaEn = generacion;
      const res = await fetch(url, { credentials: 'same-origin', cache: 'no-cache' });
      if (res.ok && !res.redirected) {
        await guardar(esPagina(url) ? PAGINAS : ESTATICOS, url.href, res, pedidaEn);
      }
    } catch (err) {
      console.warn('[SW] Precarga pendiente:', ruta);
    }
  })));
});

/** Red primero; si falla o tarda demasiado, se usa la copia local. */
async function redPrimero(event, nombreCache, opciones = {}) {
  const { request } = event;
  const guardable = sePuedeGuardar(new URL(request.url));
  const pedidaEn = generacion;
  const red = fetch(request).then(async (res) => {
    if (guardable && res.ok && !res.redirected && res.type === 'basic') {
      await guardar(nombreCache, request, res.clone(), pedidaEn);
    }
    return res;
  });
  event.waitUntil(red.catch(() => {}));

  const copiaLocal = () => caches.match(request, opciones);
  try {
    const lenta = new Promise((resolver) => setTimeout(resolver, ESPERA_RED_MS))
      .then(copiaLocal).then((c) => c || red);
    return await Promise.race([red, lenta]);
  } catch (err) {
    const copia = await copiaLocal();
    if (copia) return copia;
    if (request.mode === 'navigate') {
      return new Response(
        '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
        '<body style="background:#020617;color:#e2e8f0;font-family:sans-serif;text-align:center;padding:60px 20px">' +
        `<h1>Sin conexión</h1><p>Esta pantalla aún no está guardada.</p><a style="color:#00ffcc" href="${MOTOR}/mapa1.php">Ir al mapa</a>`,
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    return Response.error();
  }
}

async function cachePrimero(request) {
  const copia = await caches.match(request);
  if (copia) return copia;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    const cache = await caches.open(ESTATICOS);
    await cache.put(request, res.clone());
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const local = url.origin === self.location.origin;

  // Sin respondWith: login, logueo y logout van directo del navegador a PHP.
  // Al iniciar o cerrar sesión se borran las páginas guardadas del usuario anterior.
  if (local && esAcceso(url)) {
    if (cambiaSesion(url)) event.waitUntil(borrarPrivado());
    return;
  }
  if (request.method !== 'GET') return;

  if (local) {
    if (url.pathname.endsWith('/guardar_progreso.php')) return;      // API: siempre a la red
    if (request.mode === 'navigate' || esPagina(url)) {
      // nucleo.php es el mismo HTML para cualquier ?isla=N
      const opciones = url.pathname.endsWith('/nucleo.php') ? { ignoreSearch: true } : {};
      event.respondWith(redPrimero(event, PAGINAS, opciones));
    } else {
      event.respondWith(redPrimero(event, ESTATICOS));
    }
  } else if (CDN.includes(url.hostname)) {
    event.respondWith(cachePrimero(request));
  }
});
