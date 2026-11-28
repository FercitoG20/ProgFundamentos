// Mapa de un grado (lo comparten los tres): escenario 3D (Three.js) y ruta ordenada de las 10 islas.

import { crearProgreso, TEXTO_SYNC } from './motor/progreso.js';
import { registrarPWA } from './motor/pwa.js';
import { el } from './motor/dom.js';
import { sonar } from './motor/audio.js';
import { crearMapa3D } from './mapa3d.js';
import { crearCajon } from './mapa-cajon.js';

const $ = (id) => document.getElementById(id);
const catalogo = JSON.parse($('catalogo').textContent);
const { usuario, grado, mapa, nucleo: pantallaRetos } = document.body.dataset;
const progreso = crearProgreso({ usuarioId: Number(usuario), grado: Number(grado), catalogo });
window.pfProgreso = progreso;     // lo reutiliza el indicador de red del encabezado

const LLAVE_RUTA = 'pf:mapa:ruta';     // la preferencia de ver la ruta vale para los tres mapas

let mapa3d = null;
let saliendo = false;
let listaCentrada = null;

const ICONOS = {
    completada: 'ri-check-line', activa: 'ri-arrow-right-line',
    construccion: 'ri-tools-line', bloqueada: 'ri-lock-2-line',
};

function textoEstado(isla, e) {
    switch (e.estado) {
        case 'completada':   return 'Sincronizada · Repasar';
        case 'activa':       return e.hechos ? `${e.hechos}/${e.total} retos · Continuar` : `${e.total} retos · Iniciar`;
        case 'construccion': return 'En construcción';
        default:             return `Bloqueada · Ver ${e.total || 'sus'} niveles`;
    }
}

function resaltar(id) {
    // Sin puntero encima, queda marcada la isla cuyo cajón está abierto.
    const marcada = id ?? cajon.abierta();
    mapa3d?.resaltar(marcada);
    document.querySelectorAll('.isla').forEach((b) => {
        b.classList.toggle('resaltada', Number(b.dataset.id) === marcada);
        b.setAttribute('aria-expanded', String(Number(b.dataset.id) === cajon.abierta()));
    });
}

/** Toda isla se puede inspeccionar, incluso las bloqueadas. */
function abrir(isla) {
    if (saliendo) return;
    const bloqueada = !progreso.estadoIsla(isla.id).desbloqueada;
    sonar(bloqueada ? 'quitar' : 'toque');
    if (bloqueada) mapa3d?.negar(isla.id);
    cajon.mostrar(isla);
    resaltar(isla.id);
}

/** Sin reto, la isla sigue desde el primer nivel pendiente; con reto, abre justo ese nivel. */
function iniciar(isla, reto) {
    if (saliendo || progreso.estadoIsla(isla.id).estado === 'bloqueada') return;
    saliendo = true;
    sonar('toque');
    resaltar(isla.id);
    // La cámara viaja a la isla antes de cambiar de pantalla.
    const espera = mapa3d?.enfocar(isla.id) ?? 0;
    document.body.classList.add('saliendo');
    const destino = `${pantallaRetos}?isla=${isla.id}${reto ? `&reto=${reto.id}` : ''}`;
    setTimeout(() => { location.href = destino; }, espera);
}

const cajon = crearCajon({
    raiz: $('cajon'), catalogo, progreso, alIniciar: iniciar, alVer: abrir,
    alCerrar(id) {
        $('ruta').querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
        resaltar(null);
    },
});

/* ---------- Panel de ruta colapsable ---------- */

function mostrarRuta(visible, { recordar = true } = {}) {
    document.body.classList.toggle('ruta-oculta', !visible);
    $('btn-mostrar-ruta').hidden = visible;
    $('btn-ocultar-ruta').setAttribute('aria-expanded', String(visible));
    if (!recordar) return;
    try { localStorage.setItem(LLAVE_RUTA, visible ? 'visible' : 'oculta'); } catch { /* solo dura esta visita */ }
    $(visible ? 'btn-ocultar-ruta' : 'btn-mostrar-ruta').focus({ preventScroll: true });
}

function pintarRuta() {
    const actual = catalogo.find((i) => progreso.estadoIsla(i.id).estado === 'activa')?.id;
    const enfocada = Number(document.activeElement?.closest('.isla')?.dataset.id);

    $('ruta').replaceChildren(...catalogo.map((isla) => {
        const e = progreso.estadoIsla(isla.id);
        const puntos = e.total
            ? el('span', { class: 'isla-puntos', 'aria-hidden': 'true' },
                ...Array.from({ length: e.total }, (_, i) => el('i', { class: i < e.hechos ? 'hecho' : '' })))
            : null;
        return el('li', { class: e.estado === 'completada' ? 'recorrida' : '' },
            el('button', {
                type: 'button',
                class: `isla ${e.estado}${isla.id === actual ? ' actual' : ''}${cajon.abierta() === isla.id ? ' resaltada' : ''}`,
                style: `--color:${isla.color}`,
                'data-id': String(isla.id),
                'aria-haspopup': 'dialog',
                'aria-expanded': String(cajon.abierta() === isla.id),
                onclick: () => abrir(isla),
                onpointerenter: () => resaltar(isla.id),
                onpointerleave: () => resaltar(null),
                onfocus: () => resaltar(isla.id),
            },
            el('span', { class: 'isla-numero' }, String(isla.id)),
            el('span', { class: 'isla-datos' },
                el('strong', {}, isla.titulo),
                el('small', {}, textoEstado(isla, e)),
                puntos),
            el('i', { class: `isla-icono ${ICONOS[e.estado]}`, 'aria-hidden': 'true' })));
    }));

    if (enfocada) $('ruta').querySelector(`[data-id="${enfocada}"]`)?.focus({ preventScroll: true });

    // La lista se desplaza sola hasta la isla en curso, sin mover la pantalla.
    if (actual && actual !== listaCentrada && $('ruta').clientHeight) {
        listaCentrada = actual;
        const lista = $('ruta');
        const item = lista.querySelector('.actual').parentElement;
        lista.scrollTop = item.offsetTop - (lista.clientHeight - item.offsetHeight) / 2;
    }
}

function pintar() {
    const total = catalogo.reduce((n, i) => n + (i.retos.length || 5), 0);
    const hechos = catalogo.reduce((n, i) => n + progreso.estadoIsla(i.id).hechos, 0);
    const porcentaje = Math.min(100, Math.round((hechos / total) * 100));
    $('avance-relleno').style.width = `${porcentaje}%`;
    $('avance-texto').textContent = `${porcentaje}%`;
    $('ruta-avance').textContent = `${porcentaje}%`;
    $('racha').textContent = String(progreso.racha());
    $('xp').textContent = String(progreso.xp());
    $('estado-sync').textContent = TEXTO_SYNC[progreso.estadoSync()];
    pintarRuta();
    cajon.pintar();
    mapa3d?.actualizar();
}

function sin3d(motivo) {
    console.warn('Vista 3D no disponible, queda la ruta.', motivo);
    mapa3d = null;
    document.body.classList.add('sin-3d');
    // Sin escenario, la lista es la única forma de navegar: siempre visible.
    mostrarRuta(true, { recordar: false });
}

function montar3d() {
    try {
        mapa3d = crearMapa3D({
            escenario: $('escenario'), lienzo: $('map-canvas'), capa: $('etiquetas'), catalogo, el,
            estadoIsla: progreso.estadoIsla, alElegir: abrir, alResaltar: resaltar,
        });
        $('reset-view-button').addEventListener('click', () => mapa3d?.vistaGeneral());
        $('map-canvas').addEventListener('webglcontextlost', () => sin3d('contexto WebGL perdido'));
    } catch (error) {
        sin3d(error);
    }
}

// Al volver con "atrás", Safari restaura la página: se deshace la salida.
window.addEventListener('pageshow', (ev) => {
    if (!ev.persisted) return;
    saliendo = false;
    document.body.classList.remove('saliendo');
    cajon.ocultar({ avisar: false });
    resaltar(null);
    mapa3d?.vistaGeneral(0);
});

$('btn-ocultar-ruta').addEventListener('click', () => mostrarRuta(false));
$('btn-mostrar-ruta').addEventListener('click', () => {
    mostrarRuta(true);
    listaCentrada = null;
    pintarRuta();
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cajon.ocultar(); });

let rutaOculta = false;
try { rutaOculta = localStorage.getItem(LLAVE_RUTA) === 'oculta'; } catch { /* visible */ }
mostrarRuta(!rutaOculta, { recordar: false });

progreso.alCambiar(pintar);
montar3d();
pintar();
progreso.sincronizar();
registrarPWA(catalogo, { mapa, nucleo: pantallaRetos });
