// Motor de Núcleos de Lógica: carga la isla pedida (?isla=N) y dirige la sesión.

import { crearProgreso, TEXTO_SYNC } from './progreso.js';
import { MECANICAS } from './retos.js';
import { sonar, conectarBotonSilencio } from './audio.js';
import { registrarPWA } from './pwa.js';
import { el } from './dom.js';

const VIDAS_MAX = 5;
const $ = (id) => document.getElementById(id);

const catalogo = JSON.parse($('catalogo').textContent);
const progreso = crearProgreso({ usuarioId: Number(document.body.dataset.usuario), catalogo });
const idIsla = Number(new URLSearchParams(location.search).get('isla') || 1);
const isla = catalogo.find((i) => i.id === idIsla);

const escena = $('escena');
const principal = $('btn-principal');
const limpiar = $('btn-limpiar');
const acciones = $('acciones');
const retro = $('retro');
const btnRetro = $('btn-retro');

let sesion = null;     // { retos, cola, indice, vidas, xp, repaso, mecanica, ultimoOk }

function pintarMarcadores() {
    $('racha').textContent = `🔥 ${progreso.racha()}`;
    $('xp').textContent = `${progreso.xp()} XP`;
    $('estado-sync').textContent = TEXTO_SYNC[progreso.estadoSync()];
}

function pintarCeldas() {
    const vidas = sesion ? sesion.vidas : VIDAS_MAX;
    $('celdas').replaceChildren(...Array.from({ length: VIDAS_MAX }, (_, i) =>
        el('span', { class: i < vidas ? 'celda' : 'celda vacia' })));
    $('celdas').setAttribute('aria-label', `Integridad del núcleo: ${vidas} de ${VIDAS_MAX}`);
}

function pintarPasos() {
    const hechos = progreso.completados();
    const actual = sesion.cola[sesion.indice];
    $('pasos').replaceChildren(...sesion.retos.map((r) => {
        const listo = sesion.repaso
            ? sesion.cola.indexOf(r) < sesion.indice
            : `${idIsla}-${r.id}` in hechos;
        return el('span', { class: `paso${listo ? ' hecho' : ''}${r === actual ? ' actual' : ''}` });
    }));
}

/** Pantalla informativa: bloqueo, error, victoria o colapso. */
function pantalla({ icono, titulo, texto, datos = [], botones }) {
    acciones.hidden = true;
    retro.hidden = true;
    escena.replaceChildren(el('section', { class: 'pantalla panel' },
        el('div', { class: 'pantalla-icono', 'aria-hidden': 'true' }, icono),
        el('h1', {}, titulo),
        el('p', {}, texto),
        datos.length ? el('div', { class: 'resumen' }, ...datos.map(([valor, etiqueta]) =>
            el('div', {}, el('strong', {}, valor), el('span', {}, etiqueta)))) : null,
        el('div', { class: 'pantalla-botones' }, ...botones,
            el('a', { class: 'enlace-inicio', href: '../../home.php' }, 'Ir al inicio'))));
    escena.querySelector('.btn')?.focus({ preventScroll: true });
    escena.scrollTop = 0;
}

const enlace = (texto, href, clase = 'primario') => el('a', { class: `btn ${clase}`, href }, texto);
const aMapa = (clase) => enlace('Volver al mapa', 'mapa1.php', clase);

function iniciarSesion() {
    const hechos = progreso.completados();
    const pendientes = sesion.retos.filter((r) => !(`${idIsla}-${r.id}` in hechos));
    Object.assign(sesion, {
        repaso: pendientes.length === 0,
        cola: pendientes.length ? pendientes : sesion.retos,
        indice: 0,
        vidas: VIDAS_MAX,
        xp: 0,
    });
    pintarCeldas();
    mostrarReto();
}

function mostrarReto() {
    const reto = sesion.cola[sesion.indice];
    const tipo = MECANICAS[reto.tipo];
    const zona = el('div', { class: 'zona' });
    const numero = sesion.retos.indexOf(reto) + 1;

    escena.replaceChildren(el('article', { class: 'reto' },
        el('p', { class: 'etiqueta' },
            `${tipo.nombre} · ${numero}/${sesion.retos.length}${sesion.repaso ? ' · Repaso' : ''}`),
        el('h1', {}, reto.titulo),
        el('p', { class: 'consigna' }, reto.consigna),
        zona,
        el('p', { class: 'pista' }, tipo.pista)));

    retro.hidden = true;
    acciones.hidden = false;
    principal.disabled = true;
    sesion.mecanica = null;    // evita consultar la mecánica del reto anterior al montar
    sesion.mecanica = tipo.montar(reto, zona, () => { principal.disabled = !sesion.mecanica?.listo(); });
    limpiar.hidden = reto.tipo === 'bug' || reto.tipo === 'salida';
    pintarPasos();
    escena.scrollTop = 0;
}

function verificar() {
    const { mecanica } = sesion;
    if (acciones.hidden || !mecanica.listo()) return;
    const reto = sesion.cola[sesion.indice];
    const ok = mecanica.evaluar();
    mecanica.marcar(ok);
    sesion.ultimoOk = ok;

    let lineas;
    if (ok) {
        const ganada = progreso.completar(idIsla, reto.id);
        sesion.xp += ganada;
        sonar('acierto');
        $('retro-titulo').textContent = ganada ? `✓ Sincronizado  +${ganada} XP` : '✓ Sincronizado';
        lineas = [reto.exito];
    } else {
        sesion.vidas--;
        progreso.fallar(idIsla, reto.id);
        sonar('fallo');
        $('retro-titulo').textContent = '✕ Anomalía: pierdes 1 celda';
        lineas = reto.fallo;
    }
    $('retro-texto').replaceChildren(...lineas.map((l) => el('p', {}, l)));
    btnRetro.textContent = ok ? 'Continuar' : (sesion.vidas > 0 ? 'Reintentar' : 'Ver diagnóstico');

    retro.className = `retro ${ok ? 'es-correcto' : 'es-error'}`;
    retro.hidden = false;
    acciones.hidden = true;
    pintarCeldas();
    pintarPasos();
    btnRetro.focus({ preventScroll: true });
    // En pantallas bajas, mantiene visible lo que se acaba de marcar.
    escena.querySelector('.elegida, .hueco')?.scrollIntoView({ block: 'nearest' });
}

function continuar() {
    if (sesion.ultimoOk) {
        sesion.indice++;
        if (sesion.indice >= sesion.cola.length) return victoria();
    } else if (sesion.vidas <= 0) {
        return colapso();
    }
    mostrarReto();
}

function victoria() {
    sonar('victoria');
    const siguiente = catalogo.find((i) => i.id === idIsla + 1);
    const hayMas = siguiente && siguiente.retos.length > 0
        && progreso.estadoIsla(siguiente.id).desbloqueada;
    let texto = `Completaste ${isla.titulo}.`;
    if (siguiente && !siguiente.retos.length) texto += ` La isla ${siguiente.titulo} está en construcción.`;

    pantalla({
        icono: '⚡', titulo: 'Núcleo sincronizado', texto,
        datos: [[`+${sesion.xp}`, 'XP ganada'], [`${sesion.vidas}/${VIDAS_MAX}`, 'Integridad'], [`🔥 ${progreso.racha()}`, 'Racha']],
        botones: hayMas
            ? [enlace(`Siguiente: ${siguiente.titulo}`, `nucleo.php?isla=${siguiente.id}`), aMapa('secundario')]
            : [aMapa()],
    });
}

function colapso() {
    sonar('colapso');
    pantalla({
        icono: '🛑', titulo: 'Núcleo colapsado',
        texto: 'Te quedaste sin celdas. Los retos que ya resolviste siguen guardados.',
        botones: [el('button', { type: 'button', class: 'btn primario', onclick: iniciarSesion }, 'Recargar núcleo'),
                  aMapa('secundario')],
    });
}

async function arrancar() {
    conectarBotonSilencio($('btn-silencio'));
    progreso.alCambiar(pintarMarcadores);
    pintarCeldas();
    pintarMarcadores();
    registrarPWA(catalogo);

    if (!isla) {
        return pantalla({ icono: '🛰️', titulo: 'Isla desconocida', texto: 'Esa isla no existe.', botones: [aMapa()] });
    }
    document.title = `${isla.titulo} · Núcleos de Lógica`;
    $('nombre-isla').textContent = `Isla ${isla.id} · ${isla.titulo}`;

    // Espera breve al servidor para respetar el avance hecho en otro dispositivo.
    await Promise.race([progreso.sincronizar(), new Promise((r) => setTimeout(r, 2500))]);

    const estado = progreso.estadoIsla(idIsla);
    if (!estado.desbloqueada) {
        const previa = catalogo.find((i) => i.id === idIsla - 1);
        return pantalla({ icono: '🔒', titulo: 'Isla bloqueada',
            texto: `Completa primero la isla ${previa.titulo}.`, botones: [aMapa()] });
    }
    if (estado.total === 0) {
        return pantalla({ icono: '🛠️', titulo: 'En construcción',
            texto: `Los retos de ${isla.titulo} llegarán pronto.`, botones: [aMapa()] });
    }

    try {
        const res = await fetch(`contenido/isla${String(idIsla).padStart(2, '0')}.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { retos } = await res.json();
        sesion = { retos: retos.filter((r) => MECANICAS[r.tipo]) };
    } catch (error) {
        console.error(error);
        return pantalla({ icono: '📡', titulo: 'No se pudo cargar la isla',
            texto: 'Conéctate a internet al menos una vez para descargar sus retos.',
            botones: [el('button', { type: 'button', class: 'btn primario', onclick: () => location.reload() }, 'Reintentar'),
                      aMapa('secundario')] });
    }
    iniciarSesion();
}

principal.addEventListener('click', verificar);
btnRetro.addEventListener('click', continuar);
limpiar.addEventListener('click', () => { sonar('quitar'); mostrarReto(); });

// Atajos de escritorio: 1-9 eligen, Backspace deshace, Enter confirma.
document.addEventListener('keydown', (ev) => {
    if (!sesion?.mecanica || acciones.hidden || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Enter' && sesion.mecanica.listo() && !ev.target.closest('a, #btn-limpiar, #btn-silencio')) {
        ev.preventDefault();
        verificar();
    } else if (/^[1-9]$/.test(ev.key)) {
        sesion.mecanica.tecla(Number(ev.key));
    } else if (ev.key === 'Backspace') {
        ev.preventDefault();
        sesion.mecanica.tecla('Backspace');
    }
});

arrancar();
