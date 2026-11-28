// Registra el service worker y deja listas las pantallas para usarse sin conexión.
// Requiere HTTPS o localhost.

const RAIZ = '/AppCurso';

export function registrarPWA(catalogo, { mapa, nucleo }) {
    if (!('serviceWorker' in navigator)) return;

    // Carpeta del grado abierto (PrimerG, SegundoG o TercerG).
    const base = location.pathname.slice(0, location.pathname.lastIndexOf('/'));
    const urls = [
        `${RAIZ}/home.php`,
        `${base}/${mapa}`,
        `${base}/${nucleo}`,
        `${RAIZ}/arena.php`,
        `${RAIZ}/clasificacion.php`,
        ...catalogo.filter((i) => i.retos.length)
            .map((i) => `${base}/contenido/isla${String(i.id).padStart(2, '0')}.json`),
    ];

    navigator.serviceWorker.register(`${RAIZ}/sw.js`)
        .then(() => navigator.serviceWorker.ready)
        .then((registro) => registro.active?.postMessage({ tipo: 'precargar', urls }))
        .catch((error) => console.warn('Service Worker no disponible:', error));
}
