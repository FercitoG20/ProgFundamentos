// Tutor contextual sin teclado: dudas rápidas y pistas progresivas para el reto en pantalla.
// Contenido por reto (opcional) en los JSON: "explicacion_duda" y "pistas".

import { el } from './dom.js';
import { prosaHablada } from './dictado.js';

/** Se usan cuando un reto no trae explicaciones propias. */
const GENERALES = {
    completar: {
        pregunta: '¿Cómo lleno los huecos?',
        respuesta: 'Lee la línea completa y piensa qué tipo de palabra falta: una palabra reservada, un nombre o un valor. Algunas fichas sobran.',
    },
    ordenar: {
        pregunta: '¿Por qué importa el orden?',
        respuesta: 'La computadora ejecuta una línea a la vez, de arriba hacia abajo. Una línea solo puede usar lo que las anteriores ya prepararon.',
    },
    bug: {
        pregunta: '¿Cómo encuentro la anomalía?',
        respuesta: 'Compara lo que pide la consigna con lo que hace cada línea. Sigue los valores paso a paso hasta que algo no cuadre.',
    },
    salida: {
        pregunta: '¿Cómo predigo la salida?',
        respuesta: 'Recorre el código como si fueras la máquina: anota el valor de cada variable y qué se imprime en cada paso.',
    },
};

function normalizar(reto) {
    const dudas = (Array.isArray(reto.explicacion_duda) ? reto.explicacion_duda : [])
        .filter((d) => d?.pregunta && d?.respuesta);
    const pistas = (Array.isArray(reto.pistas) ? reto.pistas : []).filter(Boolean);
    return {
        dudas: dudas.length ? dudas : [GENERALES[reto.tipo]],
        pistas: pistas.length ? pistas : (reto.fallo || []),
    };
}

export function crearTutor(reto, { hablar, callar }) {
    const { dudas, pistas } = normalizar(reto);
    let pista = -1;
    let frases = [];

    const titulo = el('h2', {});
    const texto = el('p', {});
    const tarjeta = el('section', { class: 'tutor-tarjeta panel', hidden: true, 'aria-live': 'polite' },
        el('header', {},
            el('i', { class: 'ri-lightbulb-flash-line', 'aria-hidden': 'true' }), titulo,
            el('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Cerrar explicación', onclick: () => cerrarTarjeta() },
                el('i', { class: 'ri-close-line', 'aria-hidden': 'true' }))),
        texto);

    const chips = [];
    function chip(etiqueta, icono, accion) {
        const boton = el('button', { type: 'button', class: 'tutor-chip', 'aria-pressed': 'false' },
            el('i', { class: icono, 'aria-hidden': 'true' }), el('span', {}, etiqueta));
        boton.addEventListener('click', () => {
            chips.forEach((c) => c.setAttribute('aria-pressed', String(c === boton)));
            accion();
        });
        chips.push(boton);
        return boton;
    }

    function mostrar(encabezado, respuesta) {
        titulo.textContent = encabezado;
        texto.textContent = respuesta;
        tarjeta.hidden = false;
        frases = [prosaHablada(encabezado), prosaHablada(respuesta)];
        hablar(frases);
        tarjeta.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function cerrarTarjeta() {
        tarjeta.hidden = true;
        frases = [];
        callar();
        chips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
        abrir.focus({ preventScroll: true });
    }

    const opciones = el('div', { class: 'tutor-opciones', id: 'tutor-opciones', role: 'group', 'aria-label': 'Dudas frecuentes', hidden: true },
        ...dudas.map((d) => chip(d.pregunta, 'ri-question-line', () => mostrar(d.pregunta, d.respuesta))),
        pistas.length ? chip('Dame una pista', 'ri-key-2-line', () => {
            // Cada toque revela la siguiente pista y al final vuelve a la primera.
            pista = (pista + 1) % pistas.length;
            mostrar(`Pista ${pista + 1} de ${pistas.length}`, pistas[pista]);
        }) : null);

    const abrir = el('button', { type: 'button', class: 'tutor-abrir', 'aria-expanded': 'false', 'aria-controls': 'tutor-opciones' },
        el('i', { class: 'ri-question-answer-line', 'aria-hidden': 'true' }),
        el('span', {}, 'Tengo dudas / Explicar concepto'));
    abrir.addEventListener('click', () => {
        const mostrarOpciones = opciones.hidden;
        opciones.hidden = !mostrarOpciones;
        abrir.setAttribute('aria-expanded', String(mostrarOpciones));
        if (!mostrarOpciones) {
            if (!tarjeta.hidden) cerrarTarjeta();
            return;
        }
        opciones.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });

    return {
        nodo: el('div', { class: 'tutor' }, abrir, opciones, tarjeta),
        /** Frases de la explicación abierta, si la hay. */
        frases: () => frases,
    };
}
