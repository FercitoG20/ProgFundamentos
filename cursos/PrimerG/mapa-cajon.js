// Cajón de isla: descripción, niveles (completado, actual, bloqueado) y acción principal.
// Cada nivel completado o disponible se puede jugar por separado.
// Las islas bloqueadas también se abren, como vista previa sin retos jugables.

import { el } from './motor/dom.js';
import { MECANICAS } from './motor/retos.js';

const CHIPS = {
    completada: 'Completada', activa: 'Disponible', bloqueada: 'Bloqueada', construccion: 'En construcción',
};
const NIVEL = {
    completado: { texto: 'Completado', icono: 'ri-check-line', accion: 'Rejugar', iconoAccion: 'ri-restart-line' },
    actual: { texto: 'Disponible', icono: 'ri-play-fill', accion: 'Jugar', iconoAccion: 'ri-arrow-right-s-line' },
    bloqueado: { texto: 'Bloqueado', icono: 'ri-lock-2-line' },
};

export function crearCajon({ raiz, catalogo, progreso, alIniciar, alVer, alCerrar }) {
    let abierta = null;

    const numero = el('span', { class: 'isla-numero', 'aria-hidden': 'true' });
    const sobre = el('p', { class: 'cajon-sobre' });
    const titulo = el('h2', { id: 'cajon-titulo' });
    const cerrar = el('button', { type: 'button', class: 'btn-icono cajon-cerrar', 'aria-label': 'Cerrar', onclick: () => ocultar() },
        el('i', { class: 'ri-close-line', 'aria-hidden': 'true' }));
    const cuerpo = el('div', { class: 'cajon-cuerpo' });
    const pie = el('div', { class: 'cajon-pie' });
    raiz.append(
        el('header', { class: 'cajon-cabeza' }, numero, el('div', { class: 'cajon-nombre' }, sobre, titulo), cerrar),
        cuerpo, pie);

    function filaNivel(isla, reto, indice, estado) {
        const { texto, icono, accion, iconoAccion } = NIVEL[estado];
        const contenido = [
            el('span', { class: 'nivel-marca', 'aria-hidden': 'true' }, el('i', { class: icono })),
            el('span', { class: 'nivel-datos' },
                el('strong', {}, reto.titulo),
                el('small', {}, [`Nivel ${indice + 1}`, MECANICAS[reto.tipo]?.nombre, texto].filter(Boolean).join(' · '))),
        ];
        return el('li', { class: `nivel ${estado}` }, accion
            ? el('button', { type: 'button', 'data-reto': String(reto.id), onclick: () => alIniciar(isla, reto) }, ...contenido,
                el('span', { class: 'nivel-ir' }, accion, el('i', { class: iconoAccion, 'aria-hidden': 'true' })))
            : el('div', {}, ...contenido));
    }

    function pintar() {
        if (!abierta) return;
        const isla = abierta;
        const e = progreso.estadoIsla(isla.id);
        const hechos = progreso.completados();
        const previa = catalogo.find((i) => i.id === isla.id - 1);
        const listo = (reto) => `${isla.id}-${reto.id}` in hechos;
        const siguiente = e.desbloqueada ? isla.retos.find((r) => !listo(r)) : null;

        raiz.style.setProperty('--color', isla.color);
        raiz.dataset.estado = e.estado;
        numero.textContent = String(isla.id);
        sobre.textContent = `Isla ${isla.id} · ${CHIPS[e.estado]}`;
        titulo.textContent = isla.titulo;

        // Se conserva la posición de lectura y el foco al repintar por una sincronización.
        const desplazamiento = cuerpo.scrollTop;
        const teniaFoco = pie.contains(document.activeElement) || cuerpo.contains(document.activeElement);

        const aviso = e.estado === 'bloqueada' && previa
            ? el('p', { class: 'cajon-aviso' }, el('i', { class: 'ri-lock-2-fill', 'aria-hidden': 'true' }),
                el('span', {}, `Completa la Isla ${previa.id} · ${previa.titulo} para desbloquear. Mientras tanto puedes explorar lo que viene.`))
            : null;

        cuerpo.replaceChildren(...[
            el('p', { class: 'cajon-descripcion' }, isla.descripcion || ''),
            aviso,
            e.total
                ? el('p', { class: 'cajon-conteo' }, `${e.hechos} de ${e.total} niveles completados`)
                : el('p', { class: 'cajon-conteo' }, 'Los retos de esta isla llegarán pronto.'),
            el('ol', { class: 'niveles' }, ...isla.retos.map((reto, i) => filaNivel(isla, reto, i,
                listo(reto) ? 'completado' : reto === siguiente ? 'actual' : 'bloqueado'))),
        ].filter(Boolean));

        const boton = (texto, icono, accion, clase = 'primario') => el('button', { type: 'button', class: `btn ${clase}`, onclick: accion },
            el('i', { class: icono, 'aria-hidden': 'true' }), el('span', {}, texto));

        let accion = null;
        if (e.estado === 'activa') {
            const n = isla.retos.indexOf(siguiente) + 1;
            accion = boton(e.hechos ? `Continuar en el nivel ${n}` : 'Comenzar nivel 1', 'ri-play-fill', () => alIniciar(isla));
        } else if (e.estado === 'completada') {
            accion = boton('Repasar la isla', 'ri-restart-line', () => alIniciar(isla));
        } else if (e.estado === 'bloqueada' && previa) {
            accion = boton(`Ver la Isla ${previa.id} · ${previa.titulo}`, 'ri-route-line', () => alVer(previa), 'secundario');
        }
        pie.replaceChildren(...(accion ? [accion] : []));
        pie.hidden = !accion;

        cuerpo.scrollTop = desplazamiento;
        if (teniaFoco && !raiz.contains(document.activeElement)) (accion || cerrar).focus({ preventScroll: true });
    }

    function mostrar(isla) {
        const cambia = abierta !== isla;
        abierta = isla;
        raiz.hidden = false;
        pintar();
        if (cambia) cuerpo.scrollTop = 0;
        cerrar.focus({ preventScroll: true });
    }

    function ocultar({ avisar = true } = {}) {
        if (!abierta) return;
        const { id } = abierta;
        abierta = null;
        raiz.hidden = true;
        if (avisar) alCerrar(id);
    }

    return { mostrar, ocultar, pintar, abierta: () => abierta?.id ?? null };
}
