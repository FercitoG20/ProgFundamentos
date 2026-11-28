// Las 4 mecánicas táctiles. Cada una devuelve:
//   listo()    -> hay una respuesta completa
//   evaluar()  -> la respuesta es correcta
//   marcar(ok) -> pinta el resultado y bloquea la interacción
//   tecla(k)   -> atajos de escritorio (1-9, Backspace)
//   narrar()   -> frases que dicta el narrador, en el mismo orden que se ve en pantalla
//   respuesta()-> lo elegido por el jugador (la Arena lo envía a PHP para calificarlo)
// Con reto.barajado el orden ya viene mezclado del servidor y se respeta.

import { el, resaltar, mezclar } from './dom.js';
import { sonar } from './audio.js';
import { codigoHablado } from './dictado.js';

const presentar = (reto, lista) => (reto.barajado ? [...lista] : mezclar(lista));

const numeroDeLinea = (i) => el('span', { class: 'num-linea', 'aria-hidden': 'true' }, String(i + 1));
const codigoSoloLectura = (lineas) => el('div', { class: 'terminal' },
    ...lineas.map((l, i) => el('div', { class: 'linea' }, numeroDeLinea(i), el('code', {}, resaltar(l)))));

const dictarCodigo = (lineas) => lineas.map((l, i) => `Línea ${i + 1}: ${codigoHablado(l)}.`);
const dictarOpciones = (opciones) => opciones.map((o, i) =>
    `Opción ${i + 1}: ${codigoHablado(o).replace(/\n/g, ', luego ')}.`);

function bloquear(raiz, ok) {
    raiz.classList.add('resuelto', ok ? 'es-correcto' : 'es-error');
    raiz.querySelectorAll('button').forEach((b) => { b.disabled = true; });
}

/* 1. Ensamblaje de sintaxis */
function completar(reto, raiz, cambio) {
    const huecos = [];                       // { boton, ficha }
    const bloque = el('div', { class: 'terminal' }, ...reto.codigo.map((linea, i) => {
        const code = el('code', {});
        linea.split('___').forEach((trozo, j) => {
            if (j > 0) {
                const hueco = { ficha: null };
                hueco.boton = el('button', { type: 'button', class: 'hueco', onclick: () => quitar(hueco) });
                huecos.push(hueco);
                code.append(hueco.boton);
            }
            code.append(resaltar(trozo));
        });
        return el('div', { class: 'linea' }, numeroDeLinea(i), code);
    }));

    const fichas = presentar(reto, reto.fichas).map((texto) => {
        const ficha = el('button', { type: 'button', class: 'ficha', onclick: () => poner(ficha) }, texto);
        return ficha;
    });

    function pintar() {
        const siguiente = huecos.find((h) => !h.ficha);
        huecos.forEach((h) => {
            h.boton.textContent = h.ficha ? h.ficha.textContent : '___';
            h.boton.classList.toggle('lleno', !!h.ficha);
            h.boton.classList.toggle('activo', h === siguiente);
            h.boton.setAttribute('aria-label', h.ficha ? `Quitar ${h.ficha.textContent}` : 'Hueco vacío');
        });
        cambio();
    }
    function poner(ficha) {
        const hueco = huecos.find((h) => !h.ficha);
        if (!hueco || ficha.disabled) return;
        hueco.ficha = ficha;
        ficha.disabled = true;
        sonar('toque');
        pintar();
    }
    function quitar(hueco) {
        if (!hueco.ficha) return;
        hueco.ficha.disabled = false;
        hueco.ficha = null;
        sonar('quitar');
        pintar();
    }

    raiz.append(bloque, el('div', { class: 'banco' }, ...fichas));
    pintar();

    return {
        narrar: () => ['Código por completar.', ...dictarCodigo(reto.codigo),
            `Fichas disponibles: ${fichas.map((f) => codigoHablado(f.textContent)).join('; ')}.`],
        listo: () => huecos.every((h) => h.ficha),
        evaluar: () => huecos.every((h, i) => h.ficha?.textContent === reto.respuestas[i]),
        respuesta: () => huecos.map((h) => h.ficha?.textContent),
        marcar: (ok) => bloquear(raiz, ok),
        tecla(k) {
            if (k === 'Backspace') {
                const ultimo = [...huecos].reverse().find((h) => h.ficha);
                if (ultimo) quitar(ultimo);
            } else if (fichas[k - 1]) poner(fichas[k - 1]);
        },
    };
}

/* 2. Ordenamiento de algoritmo */
function ordenar(reto, raiz, cambio) {
    const secuencia = [];
    const tarjetas = presentar(reto, reto.lineas).map((texto) => {
        const orden = el('span', { class: 'orden' });
        const boton = el('button', { type: 'button', class: 'tarjeta', onclick: () => alternar(item) },
            orden, el('code', {}, resaltar(texto)));
        const item = { texto, boton, orden };
        return item;
    });

    function pintar() {
        tarjetas.forEach((t) => {
            const pos = secuencia.indexOf(t);
            t.orden.textContent = pos >= 0 ? String(pos + 1) : '·';
            t.boton.classList.toggle('elegida', pos >= 0);
            t.boton.setAttribute('aria-pressed', String(pos >= 0));
        });
        cambio();
    }
    function alternar(item) {
        const pos = secuencia.indexOf(item);
        if (pos >= 0) secuencia.splice(pos, 1);
        else secuencia.push(item);
        sonar(pos >= 0 ? 'quitar' : 'toque');
        pintar();
    }

    raiz.append(el('div', { class: 'pila' }, ...tarjetas.map((t) => t.boton)));
    pintar();

    return {
        narrar: () => ['Líneas por ordenar.', ...dictarOpciones(tarjetas.map((t) => t.texto))],
        listo: () => secuencia.length === tarjetas.length,
        evaluar: () => secuencia.every((t, i) => t.texto === reto.lineas[i]),
        respuesta: () => secuencia.map((t) => t.texto),
        marcar: (ok) => bloquear(raiz, ok),
        tecla(k) {
            if (k === 'Backspace') { if (secuencia.length) alternar(secuencia[secuencia.length - 1]); }
            else if (tarjetas[k - 1]) alternar(tarjetas[k - 1]);
        },
    };
}

/* Selección única, compartida por Detector de Anomalía y Predicción de Salida */
function seleccionUnica(botones, correcto, raiz, cambio) {
    let elegido = -1;
    function elegir(i) {
        elegido = i;
        botones.forEach((b, j) => {
            b.classList.toggle('elegida', i === j);
            b.setAttribute('aria-pressed', String(i === j));
        });
        sonar('toque');
        cambio();
    }
    botones.forEach((b, i) => {
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => elegir(i));
    });
    return {
        listo: () => elegido >= 0,
        evaluar: () => elegido === correcto,
        respuesta: () => elegido,
        marcar: (ok) => bloquear(raiz, ok),
        tecla(k) { if (botones[k - 1]) elegir(k - 1); },
    };
}

/* 3. Detector de anomalía */
function bug(reto, raiz, cambio) {
    const lineas = reto.codigo.map((texto, i) =>
        el('button', { type: 'button', class: 'linea tocable' }, numeroDeLinea(i), el('code', {}, resaltar(texto))));
    raiz.append(el('div', { class: 'terminal' }, ...lineas));
    return {
        ...seleccionUnica(lineas, reto.linea - 1, raiz, cambio),
        narrar: () => ['Este es el código.', ...dictarCodigo(reto.codigo)],
    };
}

/* 4. Predicción de salida */
function salida(reto, raiz, cambio) {
    const orden = presentar(reto, reto.opciones.map((_, i) => i));
    const botones = orden.map((i) => el('button', { type: 'button', class: 'opcion' },
        el('span', { class: 'prompt', 'aria-hidden': 'true' }, '>_'),
        el('pre', {}, reto.opciones[i])));
    raiz.append(codigoSoloLectura(reto.codigo), el('div', { class: 'opciones' }, ...botones));
    const seleccion = seleccionUnica(botones, orden.indexOf(reto.correcta), raiz, cambio);
    return {
        ...seleccion,
        respuesta: () => orden[seleccion.respuesta()],     // índice en reto.opciones
        narrar: () => ['Este es el código.', ...dictarCodigo(reto.codigo),
            'Posibles salidas.', ...dictarOpciones(orden.map((i) => reto.opciones[i]))],
    };
}

export const MECANICAS = {
    completar: { nombre: 'Ensamblaje de Sintaxis', pista: 'Toca las fichas para llenar los huecos en orden.', montar: completar },
    ordenar:   { nombre: 'Ordenamiento de Algoritmo', pista: 'Toca las líneas en el orden en que deben ejecutarse.', montar: ordenar },
    bug:       { nombre: 'Detector de Anomalía', pista: 'Toca la línea corrupta.', montar: bug },
    salida:    { nombre: 'Predicción de Salida', pista: 'Elige lo que imprimirá la terminal.', montar: salida },
};
