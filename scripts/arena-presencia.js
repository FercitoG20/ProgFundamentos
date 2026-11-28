// Arena 1v1 en todas las pantallas: presencia (latido cada 2 s), lista de rivales,
// buscador por @username o #PF-XXXX, retos salientes e invitaciones entrantes. Se carga desde encabezado.php.

import { el } from '/AppCurso/cursos/PrimerG/motor/dom.js';

const RAIZ = '/AppCurso';
const INTERVALO_MS = 2000;
const INTERVALO_OCULTA_MS = 8000;      // sigue dentro de la ventana de 20 s en línea
const SEGUNDOS_INVITACION = 15;

const boton = document.getElementById('arena-boton');
const usuario = Number(boton?.dataset.usuario || 0);
const LLAVE_ESPERA = `pf:arena:espera:u${usuario}`;
const LLAVE_INVITACION = `pf:arena:invitacion:u${usuario}`;

const MENSAJES = {
    desconectado: 'Ese jugador ya no está en línea.',
    ocupado: 'Ese jugador está en otra batalla.',
    ya_en_batalla: 'Ya tienes una batalla en curso.',
    te_retaron: 'Ese jugador te acaba de retar: responde su invitación.',
    no_disponible: 'La invitación ya no está disponible.',
    sesion: 'Tu sesión expiró. Vuelve a entrar.',
    usuario: 'La sesión cambió. Recarga la página.',
    base_de_datos: 'El servidor no está disponible. Intenta de nuevo.',
    red: 'Sin conexión con el servidor.',
};
export const mensajeArena = (clave) => MENSAJES[clave] || 'No se pudo completar la acción.';

export class ErrorArena extends Error {
    constructor(clave, http = 0) {
        super(clave);
        this.clave = clave;
        this.http = http;
    }
}

/** Petición a api/arena.php. Lanza ErrorArena con la clave que devuelve PHP. */
export async function pedirArena(accion, datos = {}, espera = 8000) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), espera);
    try {
        const res = await fetch(`${RAIZ}/api/arena.php?accion=${accion}`, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario_id: usuario, ...datos }),
            signal: control.signal,
        });
        const cuerpo = await res.json().catch(() => null);
        if (!res.ok || !cuerpo?.ok) throw new ErrorArena(cuerpo?.error || 'red', res.status);
        return cuerpo;
    } catch (error) {
        throw error instanceof ErrorArena ? error : new ErrorArena('red');
    } finally {
        clearTimeout(reloj);
    }
}

export const iniciales = (nombre) => nombre.trim().split(/\s+/).slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '').join('') || '?';

const enlaceArena = (id) => `${RAIZ}/arena.php?id=${id}`;
const enEsaArena = (id) => location.pathname === `${RAIZ}/arena.php`
    && Number(new URLSearchParams(location.search).get('id')) === id;

function leer(llave) {
    try { return JSON.parse(sessionStorage.getItem(llave)); } catch { return null; }
}
function guardar(llave, valor) {
    try {
        if (valor == null) sessionStorage.removeItem(llave);
        else sessionStorage.setItem(llave, JSON.stringify(valor));
    } catch { /* modo privado: solo dura esta página */ }
}

/* ---------- Estado ---------- */

let ultimo = null;                       // último latido
let lista = null;                        // jugadores en línea
let firmaLista = '';
let reloj = null;
let enVuelo = false;
let detenido = false;
let saliendo = false;
let espera = leer(LLAVE_ESPERA);         // { id, nombre }: reto que yo envié
let invitacion = null;                   // { id, limite, tarjeta, cronometro, respondiendo }
const descartadas = new Set();
let panel, avisos, tarjetaEstado, relojEstado;
let consulta = '';                       // texto del buscador
let resultados = null;                   // null = buscando; si no, jugadores o { error }
let firmaResultados = '';
let relojBusqueda = null;
let turnoBusqueda = 0;                   // descarta respuestas de búsquedas anteriores

function irA(id) {
    if (saliendo || enEsaArena(id)) return;
    saliendo = true;
    location.assign(enlaceArena(id));
}

/* ---------- Avisos flotantes ---------- */

function quitarEstado() {
    clearTimeout(relojEstado);
    tarjetaEstado?.remove();
    tarjetaEstado = null;
}

/** Aviso del reto saliente o de un error. Solo hay uno a la vez. */
function mostrarEstado(texto, { icono = 'ri-sword-line', cancelar, dura, girando } = {}) {
    const firma = `${texto}|${icono}|${!!cancelar}`;
    if (tarjetaEstado?.dataset.firma === firma) return;
    quitarEstado();
    tarjetaEstado = el('div', { class: 'arena-aviso-tarjeta compacta', role: 'status' },
        el('i', { class: girando ? `${icono} gira` : icono, 'aria-hidden': 'true' }),
        el('p', {}, texto),
        cancelar ? el('button', { type: 'button', class: 'arena-btn secundario', onclick: cancelar }, 'Cancelar') : null);
    tarjetaEstado.dataset.firma = firma;
    avisos.append(tarjetaEstado);
    if (dura) relojEstado = setTimeout(quitarEstado, dura);
}

const avisarError = (error) => mostrarEstado(mensajeArena(error.clave), { icono: 'ri-error-warning-line', dura: 5000 });

/* ---------- Invitación entrante ---------- */

function cerrarInvitacion() {
    if (!invitacion) return;
    clearInterval(invitacion.cronometro);
    invitacion.tarjeta.remove();
    invitacion = null;
}

async function responder(respuesta) {
    const actual = invitacion;
    if (!actual || actual.respondiendo) return;
    actual.respondiendo = true;
    descartadas.add(actual.id);
    clearInterval(actual.cronometro);

    if (respuesta === 'aceptar') {
        actual.tarjeta.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        actual.tarjeta.querySelector('.arena-cuenta-texto').textContent = 'Preparando los retos…';
        try {
            await pedirArena('responder_invitacion', { batalla_id: actual.id, respuesta }, 12000);
            irA(actual.id);
        } catch (error) {
            cerrarInvitacion();
            avisarError(error);
        }
        return;
    }
    cerrarInvitacion();
    pedirArena('responder_invitacion', { batalla_id: actual.id, respuesta }).catch(() => {});
}

function mostrarInvitacion({ batalla_id: id, retador, expira_en: expira }) {
    cerrarInvitacion();
    abrirPanel(false);                    // la invitación ocupa la esquina superior derecha
    // El plazo sobrevive a un cambio de pantalla.
    const previa = leer(LLAVE_INVITACION);
    const limite = previa?.id === id ? previa.limite
        : Date.now() + Math.min(SEGUNDOS_INVITACION, expira) * 1000;
    guardar(LLAVE_INVITACION, { id, limite });

    const relleno = el('span', {});
    const texto = el('small', { class: 'arena-cuenta-texto' });
    const tarjeta = el('div', { class: 'arena-aviso-tarjeta invitacion', role: 'alertdialog', 'aria-label': `${retador.nombre} te reta a un duelo` },
        el('div', { class: 'arena-quien' },
            el('span', { class: 'arena-avatar', 'aria-hidden': 'true' }, iniciales(retador.nombre)),
            el('div', {}, el('strong', {}, retador.nombre), el('span', {}, 'te reta a un duelo 1v1'))),
        el('div', { class: 'arena-cuenta', 'aria-hidden': 'true' }, relleno),
        texto,
        el('div', { class: 'arena-aviso-botones' },
            el('button', { type: 'button', class: 'arena-btn rechazar', onclick: () => responder('rechazar') }, 'Rechazar'),
            el('button', { type: 'button', class: 'arena-btn aceptar', onclick: () => responder('aceptar') }, 'Aceptar')));
    avisos.prepend(tarjeta);
    invitacion = { id, limite, tarjeta, respondiendo: false };

    const pintar = () => {
        const resto = Math.max(0, invitacion.limite - Date.now());
        relleno.style.transform = `scaleX(${resto / (SEGUNDOS_INVITACION * 1000)})`;
        texto.textContent = `Responde en ${Math.ceil(resto / 1000)} s`;
        if (resto <= 0) responder('expirar');
    };
    invitacion.cronometro = setInterval(pintar, 100);
    pintar();
    // El navegador solo permite vibrar si el usuario ya tocó la página.
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(120);
}

/* ---------- Reto saliente ---------- */

function olvidarEspera() {
    espera = null;
    guardar(LLAVE_ESPERA, null);
    pintarLista(true);
}

async function cancelarEspera() {
    const id = espera?.id;
    olvidarEspera();
    quitarEstado();
    if (id) pedirArena('responder_invitacion', { batalla_id: id, respuesta: 'cancelar' }).catch(() => {});
}

/** Envía un duelo. Devuelve true si la invitación quedó creada. */
export async function retar(rival) {
    try {
        const { batalla_id: id } = await pedirArena('invitar', { rival_id: rival.id });
        espera = { id, nombre: rival.nombre, rival: rival.id };
        guardar(LLAVE_ESPERA, espera);
        mostrarEstado(`Esperando respuesta de ${rival.nombre}…`, { icono: 'ri-loader-4-line', girando: true, cancelar: cancelarEspera });
        abrirPanel(false);
        latir();
        return true;
    } catch (error) {
        avisarError(error);
        latir();
        return false;
    }
}

const MOTIVOS = {
    rechazada: (n) => `${n} rechazó el duelo.`,
    expirada: (n) => `${n} no respondió a tiempo.`,
    ocupado: (n) => `${n} entró en otra batalla.`,
};

function seguirEspera(enviada) {
    if (!espera) return;
    if (!enviada || enviada.batalla_id !== espera.id) {
        olvidarEspera();
        quitarEstado();
        return;
    }
    const { nombre } = espera;
    if (enviada.estado === 'pendiente') {
        mostrarEstado(`Esperando respuesta de ${nombre}…`, { icono: 'ri-loader-4-line', girando: true, cancelar: cancelarEspera });
    } else if (enviada.estado === 'preparando') {
        mostrarEstado(`${nombre} aceptó. Preparando los retos…`, { icono: 'ri-loader-4-line', girando: true });
    } else {
        olvidarEspera();
        if (enviada.estado === 'rechazada' && MOTIVOS[enviada.motivo]) {
            mostrarEstado(MOTIVOS[enviada.motivo](nombre), { icono: 'ri-close-circle-line', dura: 5000 });
        } else {
            quitarEstado();
        }
    }
}

/* ---------- Panel de jugadores ---------- */

const panelAbierto = () => panel && !panel.hidden;

export function abrirPanel(abrir = true) {
    if (!panel) return;
    if (abrir === panelAbierto()) return;
    panel.hidden = !abrir;
    boton.setAttribute('aria-expanded', String(abrir));
    if (abrir) {
        // El menú móvil y el panel no se muestran a la vez.
        const menu = document.getElementById('mobile-menu-btn');
        if (menu?.getAttribute('aria-expanded') === 'true') menu.click();
        pintarLista(true);
        panel.focus({ preventScroll: true });
        latir();
    }
}

const ESTADOS = {
    disponible: { texto: 'En línea', clase: '' },
    en_batalla: { texto: 'En batalla', clase: 'ocupado' },
    desconectado: { texto: 'Desconectado', clase: 'desconectado' },
};

/** Fila de un jugador: la comparten la lista de conectados y el buscador. */
function filaJugador(j) {
    const estado = ESTADOS[j.estado] || ESTADOS.desconectado;
    const activa = ultimo?.batalla_activa;
    const retado = espera?.rival === j.id;
    return el('li', {},
        el('span', { class: 'arena-avatar', 'aria-hidden': 'true' }, iniciales(j.nombre)),
        el('div', { class: 'arena-jugador' },
            el('strong', { title: j.nombre }, `@${j.username}`),
            el('span', { class: 'arena-id' }, `${j.player_id} · ${j.nombre}`),
            el('small', { class: estado.clase }, estado.texto)),
        // Sin conexión o en batalla no se puede retar: el estado ya lo explica.
        j.estado === 'disponible' ? el('button', {
            type: 'button', class: 'arena-btn aceptar', 'data-rival': j.id,
            disabled: retado || !!activa,
            onclick: (ev) => { ev.currentTarget.disabled = true; retar(j); },
        }, retado ? 'Enviado' : 'Retar a duelo') : null);
}

function pintarResultados(forzar = false) {
    if (!panelAbierto()) return;
    const zona = panel.querySelector('.arena-resultados');
    zona.hidden = !consulta;
    const firma = JSON.stringify([consulta, resultados, espera?.rival, ultimo?.batalla_activa]);
    if (!forzar && firma === firmaResultados) return;
    firmaResultados = firma;
    let contenido;
    if (consulta.replace(/^[@#]/, '').length < 2) {
        contenido = el('p', { class: 'arena-vacio' }, 'Escribe al menos 2 caracteres.');
    } else if (resultados === null) {
        contenido = el('p', { class: 'arena-vacio' }, 'Buscando…');
    } else if (resultados.error) {
        contenido = el('p', { class: 'arena-vacio' }, mensajeArena(resultados.error));
    } else if (!resultados.length) {
        contenido = el('p', { class: 'arena-vacio' }, `Ningún jugador coincide con «${consulta}».`);
    } else {
        contenido = el('ul', {}, ...resultados.map(filaJugador));
    }
    zona.replaceChildren(el('h3', {}, 'Resultados'), contenido);
}

async function buscar() {
    const texto = consulta;
    const turno = ++turnoBusqueda;
    if (texto.replace(/^[@#]/, '').length < 2) return;
    let hallados;
    try {
        hallados = (await pedirArena('buscar_jugadores', { q: texto })).jugadores;
    } catch (error) {
        hallados = { error: error.clave };
    }
    if (turno !== turnoBusqueda || texto !== consulta) return;
    resultados = hallados;
    pintarResultados();
}

function alEscribir(ev) {
    consulta = ev.target.value.trim();
    resultados = null;
    turnoBusqueda++;
    clearTimeout(relojBusqueda);
    relojBusqueda = setTimeout(buscar, 250);        // espera a que dejen de teclear
    pintarResultados();
}

function pintarLista(forzar = false) {
    if (!panelAbierto()) return;
    pintarResultados(forzar);
    const firma = JSON.stringify([lista, espera?.id, ultimo?.batalla_activa]);
    if (!forzar && firma === firmaLista) return;     // sin cambios: no se pierde el foco
    firmaLista = firma;

    const cuerpo = panel.querySelector('.arena-conectados');
    const activa = ultimo?.batalla_activa;
    const partes = [el('h3', {}, 'En línea ahora')];
    if (activa && !enEsaArena(activa)) {
        partes.unshift(el('a', { class: 'arena-btn aceptar', href: enlaceArena(activa) }, 'Volver a tu batalla en curso'));
    }
    if (lista === null) {
        partes.push(el('p', { class: 'arena-vacio' }, 'Buscando jugadores…'));
    } else if (!lista.length) {
        partes.push(el('p', { class: 'arena-vacio' }, 'Nadie más está en línea. Pide a un compañero que entre a ProgFundamentos.'));
    } else {
        partes.push(el('ul', {}, ...lista.map(filaJugador)));
    }
    cuerpo.replaceChildren(...partes);
}

/* ---------- Latido ---------- */

function pintarBadge(n) {
    const badge = boton.querySelector('.arena-badge');
    badge.querySelector('b').textContent = n === null ? '–' : String(n);
    badge.classList.toggle('vacio', !n);
    boton.setAttribute('aria-label', n === null ? 'Arena 1v1, sin conexión' : `Arena 1v1, ${n} jugadores en línea`);
}

function programar() {
    clearTimeout(reloj);
    if (!detenido) reloj = setTimeout(latir, document.hidden ? INTERVALO_OCULTA_MS : INTERVALO_MS);
}

async function latir() {
    if (enVuelo || detenido) return;
    clearTimeout(reloj);
    enVuelo = true;
    try {
        const datos = await pedirArena('heartbeat');
        ultimo = datos;
        pintarBadge(datos.conectados);

        const entrante = datos.invitacion;
        if (entrante && !descartadas.has(entrante.batalla_id)) {
            if (invitacion?.id !== entrante.batalla_id) mostrarInvitacion(entrante);
        } else if (invitacion && !invitacion.respondiendo) {
            cerrarInvitacion();                      // el retador canceló
        }
        seguirEspera(datos.enviada);
        window.dispatchEvent(new CustomEvent('pf:arena', { detail: datos }));
        if (datos.entrar_a) irA(datos.entrar_a);

        if (panelAbierto()) {
            lista = (await pedirArena('listar_online')).usuarios;
            pintarLista();
            if (consulta) buscar();                  // el estado de los hallados también cambia
        }
    } catch (error) {
        pintarBadge(null);
        if (error.http === 401 || error.clave === 'usuario') detenido = true;
        if (panelAbierto()) {
            panel.querySelector('.arena-conectados')
                .replaceChildren(el('p', { class: 'arena-vacio' }, mensajeArena(error.clave)));
            firmaLista = '';
        }
    } finally {
        enVuelo = false;
        programar();
    }
}

/* ---------- Arranque ---------- */

if (usuario) {
    avisos = el('div', { class: 'arena-avisos', 'aria-live': 'polite' });
    panel = el('section', { class: 'arena-panel glass-panel', id: 'arena-panel', role: 'dialog', 'aria-label': 'Arena 1v1: jugadores en línea', tabindex: '-1', hidden: true },
        el('header', {},
            el('h2', {}, el('i', { class: 'ri-sword-line', 'aria-hidden': 'true' }), ' Arena 1v1'),
            el('button', { type: 'button', class: 'arena-cerrar', 'aria-label': 'Cerrar', onclick: () => { abrirPanel(false); boton.focus(); } },
                el('i', { class: 'ri-close-line', 'aria-hidden': 'true' }))),
        el('p', { class: 'arena-panel-nota' }, '3 retos · 60 segundos · gana Puntos de Batalla (BP)'),
        el('label', { class: 'arena-buscar' },
            el('i', { class: 'ri-search-line', 'aria-hidden': 'true' }),
            el('input', { type: 'search', id: 'arena-busqueda', placeholder: 'Buscar @usuario o #PF-1024', maxlength: '24',
                'aria-label': 'Buscar jugadores por usuario o ID', autocomplete: 'off', autocapitalize: 'none',
                autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: alEscribir })),
        el('div', { class: 'arena-panel-cuerpo' },
            el('section', { class: 'arena-resultados', 'aria-live': 'polite', hidden: true }),
            el('section', { class: 'arena-conectados' })));
    document.body.append(panel, avisos);

    boton.addEventListener('click', () => abrirPanel(!panelAbierto()));
    document.addEventListener('click', (ev) => {
        if (!panelAbierto() || !ev.target.isConnected) return;
        if (!ev.target.closest('.arena-panel, #arena-boton, .arena-avisos, [data-abrir-arena]')) abrirPanel(false);
    });
    document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && panelAbierto()) { abrirPanel(false); boton.focus(); }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) latir(); });
    window.addEventListener('online', latir);
    // Safari restaura páginas desde memoria al volver atrás.
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) { saliendo = false; latir(); } });
    latir();
}
