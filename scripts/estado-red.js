// Indicador de red y sincronización de la barra de navegación.
// Si hay un alumno en sesión, además envía a PHP el progreso pendiente.

import { crearProgreso, GRADOS } from '/AppCurso/cursos/PrimerG/motor/progreso.js';
import { el } from '/AppCurso/cursos/PrimerG/motor/dom.js';

const chip = document.getElementById('estado-red');
const usuario = Number(chip?.dataset.usuario || 0);

const AVISOS = {
    online:        { texto: 'ONLINE', corto: 'ONLINE' },
    offline:       { texto: 'OFFLINE', corto: 'OFFLINE', clase: 'local', icono: 'ri-flashlight-fill' },
    guardado:      { texto: 'Progreso guardado localmente', corto: 'LOCAL', clase: 'local', icono: 'ri-save-3-line' },
    sincronizando: { texto: 'Sincronizando…', corto: 'SYNC', clase: 'sincronizando', icono: 'ri-loader-4-line' },
    sincronizado:  { texto: 'Progreso sincronizado', corto: 'LISTO', icono: 'ri-check-line' },
    sesion:        { texto: 'Sesión expirada', corto: 'SESIÓN', clase: 'local', icono: 'ri-lock-2-line' },
    error:         { texto: 'Sin sincronizar', corto: 'LOCAL', clase: 'local', icono: 'ri-error-warning-line' },
};

function mostrar(nombre) {
    const { texto, corto, clase = '', icono } = AVISOS[nombre];
    chip.replaceChildren(
        el('i', { class: icono || 'punto', 'aria-hidden': 'true' }),
        el('span', { class: 'largo' }, texto),
        el('span', { class: 'corto', 'aria-hidden': 'true' }, corto));
    chip.className = `estado-red ${clase}`;
    chip.title = texto;
    chip.setAttribute('aria-label', texto);
    chip.hidden = false;
    window.dispatchEvent(new CustomEvent('pf:red', { detail: nombre }));
}

function conSesion() {
    // La pantalla de juego comparte su instancia: el indicador refleja cada acierto al momento.
    const progreso = window.pfProgreso ?? crearProgreso({ usuarioId: usuario, catalogo: [] });
    // Lo que quedó pendiente en los otros grados se envía desde cualquier pantalla.
    const otros = GRADOS.filter((g) => g !== progreso.grado)
        .map((grado) => crearProgreso({ usuarioId: usuario, catalogo: [], grado }));
    const todos = [progreso, ...otros];
    const hayPendientes = () => todos.some((p) => p.pendientes() > 0);
    let habiaPendientes = hayPendientes();
    let reloj;

    function pintar() {
        clearTimeout(reloj);
        const rezagado = otros.find((p) => p.pendientes() > 0);
        let estado = progreso.estadoSync();
        if (estado === 'sincronizado' && rezagado) estado = rezagado.estadoSync();
        const pendientes = hayPendientes();

        if (!navigator.onLine || estado === 'sin-conexion') {
            mostrar(pendientes ? 'guardado' : 'offline');
        } else if (estado === 'pendiente') {
            mostrar('sincronizando');
        } else if (estado === 'sincronizado') {
            if (habiaPendientes) {
                mostrar('sincronizado');
                reloj = setTimeout(() => mostrar('online'), 3500);
            } else {
                mostrar('online');
            }
        } else if (pendientes) {
            mostrar('guardado');
        } else {
            mostrar(estado === 'sesion' ? 'sesion' : 'error');
        }
        // El aviso "sincronizado" se muestra solo tras vaciar una cola.
        if (pendientes) habiaPendientes = true;
        else if (estado === 'sincronizado') habiaPendientes = false;
    }

    todos.forEach((p) => p.alCambiar(pintar));
    window.addEventListener('online', pintar);
    pintar();
    progreso.sincronizar();
    otros.filter((p) => p.pendientes() > 0).forEach((p) => p.sincronizar());
}

/** Sin sesión solo se comprueba el servidor: HEAD no pasa por la caché del service worker. */
function sinSesion() {
    async function comprobar() {
        try {
            await fetch('/AppCurso/manifest.json', { method: 'HEAD', cache: 'no-store' });
            mostrar('online');
        } catch {
            mostrar('offline');
        }
    }
    window.addEventListener('online', comprobar);
    window.addEventListener('offline', () => mostrar('offline'));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') comprobar();
    });
    setInterval(() => { if (document.visibilityState === 'visible') comprobar(); }, 30000);
    comprobar();
}

if (chip) (usuario ? conSesion : sinSesion)();
