// Registro silencioso de la PWA. Lo carga cabeza.php en todas las pantallas.
// La app no muestra botones ni avisos de instalación: cada quien crea su acceso directo desde el menú del navegador.
(() => {
    const SW = '/AppCurso/sw.js';
    const COMPILADOR = '/AppCurso/Navegaciones/compilador.php';

    // Los service workers solo existen en HTTPS, localhost o un origen marcado como seguro.
    if (!('serviceWorker' in navigator)) return;

    window.addEventListener('load', () => navigator.serviceWorker.register(SW)
        .catch((error) => console.warn('Service Worker no disponible:', error)));
    // Al cambiar de sesión se borran las páginas guardadas: el compilador debe seguir disponible sin conexión.
    navigator.serviceWorker.ready.then(async (registro) => {
        const url = new URL(COMPILADOR, location.origin).href;
        if (!(await caches.match(url, { ignoreVary: true }))) {
            registro.active?.postMessage({ tipo: 'precargar', urls: [url] });
        }
    });
})();
