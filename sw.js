// Service Worker de ProgFundamentos (offline-first). Incluye la portada, la Clasificación y el Compilador.
const VERSION = 'v17';
const ESTATICOS = `progfundamentos-estaticos-${VERSION}`;
const PAGINAS = `progfundamentos-paginas-${VERSION}`;   // HTML con datos de sesión
const ESPERA_RED_MS = 4000;

const BASE = '/AppCurso';
const MOTOR = `${BASE}/cursos/PrimerG`;
// 2do y 3er Grado comparten el motor del 1ro: solo cambian sus pantallas y su contenido.
const GRADOS_EXTRA = [[`${BASE}/cursos/SegundoG`, 2], [`${BASE}/cursos/TercerG`, 3]];
const ISLAS = Array.from({ length: 10 }, (_, i) => `isla${String(i + 1).padStart(2, '0')}.json`);
// Tiempo real: nunca se interceptan ni se guardan (Network-Only).
const SOLO_RED = ['arena', 'generar_retos_ia', 'clasificacion', 'compilar'].map((n) => `${BASE}/api/${n}.php`);
// Pantallas que se dejan listas al instalar (su barra puede llevar datos de sesión).
// Las de un grado bloqueado redirigen y por eso no se guardan.
const PRECARGA_PAGINAS = [`${BASE}/home.php`, `${BASE}/arena.php`, `${BASE}/clasificacion.php`,
  `${BASE}/Navegaciones/compilador.php`,
  ...GRADOS_EXTRA.flatMap(([dir, g]) => [`${dir}/mapa${g}.php`, `${dir}/nucleo${g}.php`])];
const PRECARGA = [
  `${BASE}/manifest.json`,
  `${BASE}/home.css`,
  `${BASE}/home.js`,
  `${BASE}/estilos/tema.css`,
  `${BASE}/estilos/estado-red.css`,
  `${BASE}/estilos/encabezado.css`,
  `${BASE}/estilos/arena-presencia.css`,
  `${BASE}/estilos/arena.css`,
  `${BASE}/estilos/rangos.css`,
  `${BASE}/estilos/clasificacion.css`,
  `${BASE}/estilos/podio.css`,
  `${BASE}/estilos/portada.css`,
  `${BASE}/estilos/compilador.css`,
  ...['tema.js', 'pwa.js', 'navegacion.js', 'estado-red.js', 'arena-presencia.js', 'clasificacion.js',
    'portada.js', 'grados-3d.js', 'compilador.js'].map((f) => `${BASE}/scripts/${f}`),
  // Tipografías e iconos locales: la interfaz se ve igual sin conexión.
  ...['fuentes.css', 'plus-jakarta-sans-latin.woff2', 'plus-jakarta-sans-latin-ext.woff2',
    'jetbrains-mono-latin.woff2', 'jetbrains-mono-latin-ext.woff2']
    .map((f) => `${BASE}/librerias/fuentes/${f}`),
  ...['remixicon.css', 'remixicon.woff2'].map((f) => `${BASE}/librerias/remixicon/${f}`),
  ...['icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png',
    'apple-touch-icon.png', 'favicon-32.png']
    .map((f) => `${BASE}/imagenes/iconos/${f}`),
  `${MOTOR}/mapa1.css`,
  `${MOTOR}/mapa1.js`,
  `${MOTOR}/mapa3d.js`,
  `${MOTOR}/mapa-cajon.js`,
  ...['motor.css', 'app.js', 'retos.js', 'progreso.js', 'audio.js', 'dom.js', 'pwa.js', 'nucleo3d.js',
    'voz.js', 'dictado.js', 'tutor.js', 'arena.js', 'arena-nucleo.js', 'musica.js', 'podio-3d.js']
    .map((f) => `${MOTOR}/motor/${f}`),
  `${BASE}/music/Heartbeat.mp3`,
  ...GRADOS_EXTRA.flatMap(([dir]) => ['islas.json', ...ISLAS].map((f) => `${dir}/contenido/${f}`)),
  ...['three.min.js', 'OrbitControls.js']
    .map((f) => `${BASE}/librerias/${f}`),
];
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([
    caches.open(ESTATICOS).then((cache) => Promise.all(
      PRECARGA.map((url) => cache.add(url)
        .catch((err) => console.warn('[SW] No se pudo precargar:', url, err)))
    )),
    ...PRECARGA_PAGINAS.map((url) => precargarPagina(url)),
  ]));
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
const sePuedeGuardar = (url) => !esAcceso(url) && !SOLO_RED.includes(url.pathname)
  && !/\/Navegaciones\/registro\//.test(url.pathname);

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
  event.waitUntil(Promise.all(event.data.urls.map(precargarPagina)));
});

/**
 * Las páginas van a la caché privada (se borra al cambiar de sesión) y solo si PHP
 * las entregó de verdad: sin sesión redirige al login y no se guarda nada.
 */
async function precargarPagina(ruta) {
  try {
    const url = new URL(ruta, self.location.origin);
    if (url.origin !== self.location.origin || !sePuedeGuardar(url)) return;
    const pedidaEn = generacion;
    const res = await fetch(url, { credentials: 'same-origin', cache: 'no-cache' });
    if (res.ok && !res.redirected) {
      await guardar(esPagina(url) ? PAGINAS : ESTATICOS, url.href, res, pedidaEn);
    } else {
      // Un cuerpo sin leer retiene la conexión: con seis (el máximo por servidor) la instalación se atasca.
      await res.body?.cancel();
    }
  } catch (err) {
    console.warn('[SW] Precarga pendiente:', ruta);
  }
}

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
        '<meta name="color-scheme" content="dark light">' +
        '<body style="background:#030712;color:#E8EEF9;font-family:system-ui,sans-serif;text-align:center;padding:60px 20px">' +
        `<h1>Sin conexión</h1><p>Esta pantalla aún no está guardada.</p><a style="color:#5EDCF3" href="${MOTOR}/mapa1.php">Ir al mapa</a>`,
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    return Response.error();
  }
}

/**
 * Audio: caché primero. Los reproductores piden fragmentos (Range) y Safari exige un 206,
 * así que se recorta del archivo completo guardado; un 206 de la red no se puede cachear.
 */
async function audio(request) {
  const cache = await caches.open(ESTATICOS);
  let completa = await cache.match(request.url);
  if (!completa) {
    const res = await fetch(request.url, { credentials: 'same-origin' });
    if (res.status !== 200) return res;
    await cache.put(request.url, res.clone()).catch(() => {});
    completa = res;
  }
  const rango = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!rango || (!rango[1] && !rango[2])) return completa;

  const datos = await completa.arrayBuffer();
  const total = datos.byteLength;
  // "bytes=-500" pide los últimos 500.
  const inicio = rango[1] ? Number(rango[1]) : Math.max(0, total - Number(rango[2]));
  const fin = rango[1] && rango[2] ? Math.min(Number(rango[2]), total - 1) : total - 1;
  if (inicio > fin) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  }
  return new Response(datos.slice(inicio, fin + 1), {
    status: 206,
    headers: {
      'Content-Type': completa.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${inicio}-${fin}/${total}`,
      'Content-Length': String(fin - inicio + 1),
      'Accept-Ranges': 'bytes',
    },
  });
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
  if (local && SOLO_RED.includes(url.pathname)) return;
  if (request.method !== 'GET') return;

  if (local) {
    if (url.pathname.endsWith('/guardar_progreso.php')) return;      // API: siempre a la red
    if (url.pathname.startsWith(`${BASE}/music/`)) {
      event.respondWith(audio(request));
    } else if (request.mode === 'navigate' || esPagina(url)) {
      // nucleo*.php y arena.php son el mismo HTML para cualquier ?isla=N o ?id=N
      const opciones = /\/(nucleo[23]?|arena)\.php$/.test(url.pathname) ? { ignoreSearch: true } : {};
      event.respondWith(redPrimero(event, PAGINAS, opciones));
    } else {
      event.respondWith(redPrimero(event, ESTATICOS));
    }
  } else if (CDN.includes(url.hostname)) {
    event.respondWith(cachePrimero(request));
  }
});
