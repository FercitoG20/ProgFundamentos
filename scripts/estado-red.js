// Indicador discreto de red y sincronización para las páginas con encabezado.
// Si hay un alumno en sesión, además envía a PHP el progreso pendiente.

import { crearProgreso } from '/AppCurso/cursos/PrimerG/motor/progreso.js';

const chip = document.getElementById('estado-red');
const usuario = Number(chip?.dataset.usuario || 0);

function mostrar(texto, clase = '') {
    chip.textContent = texto;
    chip.className = `estado-red ${clase}`;
    chip.hidden = false;
}

function conSesion() {
    const progreso = crearProgreso({
        usuarioId: usuario,
        catalogo: [],
        api: '/AppCurso/cursos/PrimerG/guardar_progreso.php',
    });
    let habiaPendientes = progreso.pendientes() > 0;
    let reloj;

    function pintar() {
        clearTimeout(reloj);
        const estado = progreso.estadoSync();
        const pendientes = progreso.pendientes() > 0;

        if (!navigator.onLine || estado === 'sin-conexion') {
            mostrar(pendientes ? '⚡ Progreso guardado localmente' : '⚡ OFFLINE', 'local');
        } else if (estado === 'pendiente') {
            mostrar('⟳ Sincronizando…', 'sincronizando');
        } else if (estado === 'sincronizado') {
            if (habiaPendientes) {
                mostrar('✓ Progreso sincronizado');
                reloj = setTimeout(() => mostrar('● ONLINE'), 3500);
            } else {
                mostrar('● ONLINE');
            }
        } else if (pendientes) {
            mostrar('⚡ Progreso guardado localmente', 'local');
        } else {
            mostrar(estado === 'sesion' ? '⚡ Sesión expirada' : '⚡ Sin sincronizar', 'local');
        }
        // El aviso "sincronizado" se muestra solo tras vaciar una cola.
        if (pendientes) habiaPendientes = true;
        else if (estado === 'sincronizado') habiaPendientes = false;
    }

    progreso.alCambiar(pintar);
    window.addEventListener('online', pintar);
    pintar();
    progreso.sincronizar();
}

/** Sin sesión solo se comprueba el servidor: HEAD no pasa por la caché del service worker. */
function sinSesion() {
    async function comprobar() {
        try {
            await fetch('/AppCurso/manifest.json', { method: 'HEAD', cache: 'no-store' });
            mostrar('● ONLINE');
        } catch {
            mostrar('⚡ OFFLINE', 'local');
        }
    }
    window.addEventListener('online', comprobar);
    window.addEventListener('offline', () => mostrar('⚡ OFFLINE', 'local'));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') comprobar();
    });
    setInterval(() => { if (document.visibilityState === 'visible') comprobar(); }, 30000);
    comprobar();
}

if (chip) (usuario ? conSesion : sinSesion)();
