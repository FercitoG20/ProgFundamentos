// Motor de Núcleos de Lógica: carga la isla pedida (?isla=N) y dirige la sesión.
// Con &reto=M abre directamente ese nivel, si ya está completado o disponible.

import { crearProgreso, TEXTO_SYNC } from './progreso.js';
import { MECANICAS } from './retos.js';
import { sonar, conectarBotonSilencio, estaSilenciado } from './audio.js';
import { crearNarrador } from './voz.js';
import { crearTutor } from './tutor.js';
import { prosaHablada } from './dictado.js';
import { registrarPWA } from './pwa.js';
import { crearNucleo } from './nucleo3d.js';
import { el } from './dom.js';

const VIDAS_MAX = 5;
const $ = (id) => document.getElementById(id);

const catalogo = JSON.parse($('catalogo').textContent);
// Cada grado define su mapa, su pantalla de retos y su nombre en el <body>.
const { usuario, grado, mapa, nucleo: pantallaRetos, nombre: nombreGrado } = document.body.dataset;
const progreso = crearProgreso({ usuarioId: Number(usuario), grado: Number(grado), catalogo });
window.pfProgreso = progreso;     // lo reutiliza el indicador de red del encabezado
const parametros = new URLSearchParams(location.search);
const idIsla = Number(parametros.get('isla') || 1);
const idReto = Number(parametros.get('reto'));
const isla = catalogo.find((i) => i.id === idIsla);

const escena = $('escena');
const principal = $('btn-principal');
const limpiar = $('btn-limpiar');
const acciones = $('acciones');
const retro = $('retro');
const btnRetro = $('btn-retro');
const btnRetroMapa = $('btn-retro-mapa');
const repetir = $('btn-repetir');
const nucleo = crearNucleo($('nucleo-canvas'), $('visor'));
const narrador = crearNarrador({
    silenciado: estaSilenciado, visor: $('visor'), invitacion: $('btn-escuchar'),
    alHablar: (activo) => nucleo.voz(activo),
});

let sesion = null;     // { retos, cola, indice, vidas, xp, repaso, directo, mecanica, ultimoOk }
let dictado = [];      // frases del reto en pantalla
let tutor = null;

function pintarRepetir() {
    repetir.hidden = !narrador.disponible;
    repetir.disabled = !dictado.length || estaSilenciado();
}

function pintarMarcadores() {
    $('racha').textContent = String(progreso.racha());
    $('xp').textContent = String(progreso.xp());
    $('estado-sync').textContent = TEXTO_SYNC[progreso.estadoSync()];
}

function pintarCeldas() {
    const vidas = sesion ? sesion.vidas : VIDAS_MAX;
    $('celdas').replaceChildren(...Array.from({ length: VIDAS_MAX }, (_, i) =>
        el('span', { class: i < vidas ? 'celda' : 'celda vacia' })));
    $('celdas').setAttribute('aria-label', `Integridad del núcleo: ${vidas} de ${VIDAS_MAX}`);
    nucleo.integridad(vidas / VIDAS_MAX);
    $('tel-integridad').textContent = `${Math.round((vidas / VIDAS_MAX) * 100)}%`;
}

/** El avance de la lección acelera el núcleo 3D. */
function pintarAvance(fraccion) {
    nucleo.progreso(fraccion);
    $('tel-avance').textContent = `${Math.round(fraccion * 100)}%`;
}

const completado = (reto) => `${idIsla}-${reto.id}` in progreso.completados();

/** Un nivel se puede abrir si ya se resolvió o si todos los anteriores están resueltos. */
const jugable = (reto) => completado(reto) || sesion.retos.slice(0, sesion.retos.indexOf(reto)).every(completado);

function pintarPasos() {
    const hechos = progreso.completados();
    const actual = sesion.cola[sesion.indice];
    pintarAvance(sesion.repaso
        ? (sesion.indice + (sesion.ultimoOk ? 1 : 0)) / sesion.cola.length
        : sesion.retos.filter((r) => `${idIsla}-${r.id}` in hechos).length / sesion.retos.length);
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
    narrador.callar();
    dictado = [];
    tutor = null;
    pintarRepetir();
    escena.replaceChildren(el('section', { class: 'pantalla panel' },
        el('div', { class: 'pantalla-icono', 'aria-hidden': 'true' }, el('i', { class: icono })),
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
const aMapa = (clase) => enlace('Volver al mapa', mapa, clase);

/** Sin argumento sigue con los pendientes; con un reto, empieza justo en él y avanza en orden. */
function iniciarSesion(desde = null) {
    const pendientes = sesion.retos.filter((r) => !completado(r));
    let cola = pendientes.length ? pendientes : sesion.retos;
    if (desde) cola = sesion.retos.slice(sesion.retos.indexOf(desde));
    Object.assign(sesion, {
        directo: !!desde,
        repaso: !desde && pendientes.length === 0,
        cola,
        indice: 0,
        vidas: VIDAS_MAX,
        xp: 0,
        ultimoOk: false,
    });
    nucleo.reiniciar();
    pintarCeldas();
    mostrarReto();
}

function mostrarReto({ leer = true } = {}) {
    narrador.callar();
    const reto = sesion.cola[sesion.indice];
    const tipo = MECANICAS[reto.tipo];
    const zona = el('div', { class: 'zona' });
    sesion.ultimoOk = false;
    const numero = sesion.retos.indexOf(reto) + 1;
    const repasando = sesion.repaso || (sesion.directo && completado(reto));
    // Al recargar la página se vuelve al mismo nivel.
    if (sesion.directo) history.replaceState(history.state, '', `?isla=${idIsla}&reto=${reto.id}`);

    escena.replaceChildren(el('article', { class: 'reto' },
        el('p', { class: 'etiqueta' },
            `${tipo.nombre} · ${numero}/${sesion.retos.length}${repasando ? ' · Repaso' : ''}`),
        el('h1', {}, reto.titulo),
        el('p', { class: 'consigna' }, reto.consigna),
        zona,
        el('p', { class: 'pista' }, tipo.pista)));
    tutor = crearTutor(reto, { hablar: narrador.leer, callar: narrador.callar });
    escena.firstElementChild.append(tutor.nodo);

    retro.hidden = true;
    acciones.hidden = false;
    principal.disabled = true;
    sesion.mecanica = null;    // evita consultar la mecánica del reto anterior al montar
    sesion.mecanica = tipo.montar(reto, zona, () => { principal.disabled = !sesion.mecanica?.listo(); });
    limpiar.hidden = reto.tipo === 'bug' || reto.tipo === 'salida';
    pintarPasos();
    escena.scrollTop = 0;

    dictado = [
        `Reto ${numero} de ${sesion.retos.length}.`,
        `${prosaHablada(reto.titulo)}.`,
        prosaHablada(reto.consigna),
        ...sesion.mecanica.narrar(),
    ];
    pintarRepetir();
    if (leer) narrador.leer(dictado);
}

const titularRetro = (icono, texto) => $('retro-titulo').replaceChildren(
    el('i', { class: icono, 'aria-hidden': 'true' }), el('span', {}, texto));

function verificar() {
    const { mecanica } = sesion;
    if (acciones.hidden || !mecanica.listo()) return;
    const reto = sesion.cola[sesion.indice];
    const ok = mecanica.evaluar();
    mecanica.marcar(ok);
    narrador.callar();
    sesion.ultimoOk = ok;

    let lineas;
    if (ok) {
        const ganada = progreso.completar(idIsla, reto.id);
        sesion.xp += ganada;
        sonar('acierto');
        nucleo.acierto();
        titularRetro('ri-checkbox-circle-fill', ganada ? `Sincronizado  +${ganada} XP` : 'Sincronizado');
        lineas = [reto.exito];
    } else {
        sesion.vidas--;
        progreso.fallar(idIsla, reto.id);
        sonar('fallo');
        nucleo.fallo();
        titularRetro('ri-alarm-warning-fill', 'Anomalía: pierdes 1 celda');
        lineas = reto.fallo;
    }
    $('retro-texto').replaceChildren(...lineas.map((l) => el('p', {}, l)));
    const avanzar = !sesion.directo ? 'Continuar'
        : sesion.indice + 1 < sesion.cola.length ? 'Siguiente nivel' : 'Finalizar';
    btnRetro.textContent = ok ? avanzar : (sesion.vidas > 0 ? 'Reintentar' : 'Ver diagnóstico');
    // Quien eligió un nivel suelto puede volver al mapa en cuanto lo resuelve.
    btnRetroMapa.hidden = !(ok && sesion.directo);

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
        if (sesion.indice >= sesion.cola.length) {
            return sesion.retos.every(completado) ? victoria() : iniciarSesion();
        }
    } else if (sesion.vidas <= 0) {
        return colapso();
    }
    mostrarReto();
}

function victoria() {
    sonar('victoria');
    nucleo.victoria();
    pintarAvance(1);
    const siguiente = catalogo.find((i) => i.id === idIsla + 1);
    const hayMas = siguiente && siguiente.retos.length > 0
        && progreso.estadoIsla(siguiente.id).desbloqueada;
    let texto = `Completaste ${isla.titulo}.`;
    if (siguiente && !siguiente.retos.length) texto += ` La isla ${siguiente.titulo} está en construcción.`;

    pantalla({
        icono: 'ri-flashlight-fill', titulo: 'Núcleo sincronizado', texto,
        datos: [[`+${sesion.xp}`, 'XP ganada'], [`${sesion.vidas}/${VIDAS_MAX}`, 'Integridad'], [String(progreso.racha()), 'Días de racha']],
        botones: hayMas
            ? [enlace(`Siguiente: ${siguiente.titulo}`, `${pantallaRetos}?isla=${siguiente.id}`), aMapa('secundario')]
            : [aMapa()],
    });
}

function colapso() {
    sonar('colapso');
    nucleo.colapso();
    pantalla({
        icono: 'ri-shield-flash-line', titulo: 'Núcleo colapsado',
        texto: 'Te quedaste sin celdas. Los retos que ya resolviste siguen guardados.',
        botones: [el('button', { type: 'button', class: 'btn primario',
            onclick: () => iniciarSesion(sesion.directo ? sesion.cola[sesion.indice] : null) }, 'Recargar núcleo'),
                  aMapa('secundario')],
    });
}

async function arrancar() {
    conectarBotonSilencio($('btn-silencio'), (silenciado) => {
        pintarRepetir();
        if (silenciado) narrador.callar();
        // Al reactivar se retoma lo que está a la vista: la explicación abierta o el reto.
        else narrador.leer(tutor?.frases().length ? tutor.frases() : dictado, { gesto: true });
    });
    pintarRepetir();
    progreso.alCambiar(pintarMarcadores);
    pintarCeldas();
    pintarMarcadores();
    registrarPWA(catalogo, { mapa, nucleo: pantallaRetos });

    if (!isla) {
        return pantalla({ icono: 'ri-compass-3-line', titulo: 'Isla desconocida', texto: 'Esa isla no existe.', botones: [aMapa()] });
    }
    document.title = `${isla.titulo} · ${nombreGrado}`;
    $('nombre-isla').textContent = `Isla ${isla.id} · ${isla.titulo}`;
    $('tel-isla').textContent = `${String(isla.id).padStart(2, '0')} · ${isla.titulo}`;

    // Espera breve al servidor para respetar el avance hecho en otro dispositivo.
    await Promise.race([progreso.sincronizar(), new Promise((r) => setTimeout(r, 2500))]);

    const estado = progreso.estadoIsla(idIsla);
    if (!estado.desbloqueada) {
        const previa = catalogo.find((i) => i.id === idIsla - 1);
        return pantalla({ icono: 'ri-lock-2-line', titulo: 'Isla bloqueada',
            texto: `Completa primero la isla ${previa.titulo}.`, botones: [aMapa()] });
    }
    if (estado.total === 0) {
        return pantalla({ icono: 'ri-tools-line', titulo: 'En construcción',
            texto: `Los retos de ${isla.titulo} llegarán pronto.`, botones: [aMapa()] });
    }

    try {
        const res = await fetch(`contenido/isla${String(idIsla).padStart(2, '0')}.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { retos } = await res.json();
        sesion = { retos: retos.filter((r) => MECANICAS[r.tipo]) };
    } catch (error) {
        console.error(error);
        return pantalla({ icono: 'ri-signal-tower-line', titulo: 'No se pudo cargar la isla',
            texto: 'Conéctate a internet al menos una vez para descargar sus retos.',
            botones: [el('button', { type: 'button', class: 'btn primario', onclick: () => location.reload() }, 'Reintentar'),
                      aMapa('secundario')] });
    }
    const pedido = sesion.retos.find((r) => r.id === idReto);
    const permitido = pedido && jugable(pedido) ? pedido : null;
    // Un nivel inexistente o aún bloqueado lleva al recorrido normal de la isla.
    if (parametros.has('reto') && !permitido) history.replaceState(history.state, '', `?isla=${idIsla}`);
    iniciarSesion(permitido);
}

principal.addEventListener('click', verificar);
btnRetro.addEventListener('click', continuar);
limpiar.addEventListener('click', () => { sonar('quitar'); mostrarReto({ leer: false }); });
repetir.addEventListener('click', () => narrador.leer(dictado, { gesto: true }));

// Atajos de escritorio: 1-9 eligen, Backspace deshace, Enter confirma.
document.addEventListener('keydown', (ev) => {
    if (!sesion?.mecanica || acciones.hidden || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    // Enter conserva su función en enlaces y botones ajenos al reto (menú, tutor, voz).
    const control = ev.target.closest('a, button');
    if (ev.key === 'Enter' && sesion.mecanica.listo() && (!control || control.closest('.zona'))) {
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
