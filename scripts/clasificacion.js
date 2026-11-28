// Ranking & Premios: pinta la tabla, alimenta el podio 3D y gestiona los canjes con BP.
// Los datos se refrescan cada 10 s; el saldo y los precios los decide PHP.

import { el } from '/AppCurso/cursos/PrimerG/motor/dom.js';
import { crearPodio } from '/AppCurso/cursos/PrimerG/motor/podio-3d.js';

const API = '/AppCurso/api/clasificacion.php';
const INTERVALO_MS = 10000;

const $ = (id) => document.getElementById(id);
const leerJson = (id) => JSON.parse($(id).textContent);
const usuario = Number(document.body.dataset.usuario);
const { licencias, rangos } = leerJson('rk-catalogo');
const nombreRango = Object.fromEntries(rangos.map((r) => [r.clave, r.nombre]));
const numero = (n) => n.toLocaleString('es-MX');

const ERRORES = {
    saldo: 'No tienes suficientes Puntos de Batalla para este canje.',
    sesion: 'Tu sesión expiró. Vuelve a entrar.',
    usuario: 'La sesión cambió. Recarga la página.',
    base_de_datos: 'El servidor no está disponible. Intenta de nuevo.',
    red: 'Sin conexión con el servidor. Si reintentas, no se cobrará dos veces.',
};

let datos = leerJson('rk-datos');
let firma = '';
let enVuelo = false;
let version = 0;                 // un canje invalida las consultas que iban en camino
let reloj = null;
let conectado = navigator.onLine;

const podio = crearPodio({ contenedor: $('podio'), lienzo: $('podio-canvas'), lista: $('podio-nombres') });

/* ---------- Servidor ---------- */

async function pedir(opciones = {}, accion = '') {
    const control = new AbortController();
    const espera = setTimeout(() => control.abort(), 8000);
    try {
        const res = await fetch(API + accion, { credentials: 'same-origin', cache: 'no-store', signal: control.signal, ...opciones });
        const cuerpo = await res.json().catch(() => null);
        if (!res.ok || !cuerpo?.ok) throw new Error(cuerpo?.error || 'red');
        if (cuerpo.usuario_id !== usuario) throw new Error('usuario');
        return cuerpo;
    } catch (error) {
        throw new Error(error.message in ERRORES ? error.message : 'red');
    } finally {
        clearTimeout(espera);
    }
}

async function refrescar() {
    clearTimeout(reloj);
    if (!enVuelo && !document.hidden) {
        enVuelo = true;
        const pedida = version;
        try {
            const nuevos = await pedir();
            if (pedida === version) {
                datos = nuevos;
                conectado = true;
                $('rk-aviso').hidden = true;
                pintar();
            }
        } catch (error) {
            conectado = false;
            $('rk-aviso').textContent = error.message === 'red'
                ? 'Sin conexión: ves los últimos datos guardados. El canje se activa al reconectar.'
                : ERRORES[error.message];
            $('rk-aviso').hidden = false;
            pintar();
        } finally {
            enVuelo = false;
        }
    }
    reloj = setTimeout(refrescar, INTERVALO_MS);
}

/* ---------- Pintado ---------- */

const insignia = (clave) => el('span', { class: `insignia ${clave}` },
    el('i', { class: clave === 'diamante' ? 'ri-vip-diamond-fill' : 'ri-shield-star-fill', 'aria-hidden': 'true' }),
    el('span', {}, nombreRango[clave]));

function pintarTabla() {
    const filas = datos.tabla.map((f) => el('tr', { class: f.yo ? 'yo' : null, 'aria-current': f.yo ? 'true' : null },
        el('td', { class: `posicion p${f.posicion}` }, String(f.posicion)),
        el('td', {}, insignia(f.rango)),
        el('td', { class: 'jugador' },
            el('strong', {}, `@${f.username}`), f.yo ? el('em', {}, 'Tú') : null,
            el('small', { class: 'id-movil' }, f.player_id)),
        el('td', { class: 'col-id' }, f.player_id),
        el('td', { class: 'num' }, numero(f.victorias)),
        el('td', { class: 'num bp' }, numero(f.bp))));
    $('tabla-cuerpo').replaceChildren(...filas);
    $('total-jugadores').textContent = datos.jugadores > datos.tabla.length
        ? `Top ${datos.tabla.length} de ${datos.jugadores}` : `${datos.jugadores} jugadores`;
}

function pintarMisDatos() {
    const yo = datos.yo;
    if (!yo) return;
    const dato = (titulo, valor, clase) => el('div', { class: clase }, el('dt', {}, titulo), el('dd', {}, valor));
    $('mis-datos').replaceChildren(
        dato('Tu posición', `#${yo.posicion}`),
        dato('Tus BP', numero(yo.bp), 'destacado'),
        dato('Victorias', numero(yo.victorias)),
        dato('Rango', insignia(yo.rango)));
}

function pintarLicencias() {
    const saldo = datos.yo?.bp ?? 0;
    document.querySelectorAll('[data-licencia]').forEach((tarjeta) => {
        const { costo } = licencias[tarjeta.dataset.licencia];
        const avance = Math.min(100, Math.floor((saldo * 100) / costo));
        const barra = tarjeta.querySelector('.licencia-barra');
        barra.setAttribute('aria-valuenow', String(avance));
        barra.firstElementChild.style.width = `${avance}%`;
        tarjeta.querySelector('.licencia-avance').textContent = saldo >= costo
            ? `¡Disponible! Tienes ${numero(saldo)} BP`
            : `${numero(saldo)} / ${numero(costo)} BP · te faltan ${numero(costo - saldo)}`;
        tarjeta.classList.toggle('disponible', saldo >= costo);
        tarjeta.querySelector('button').disabled = !conectado || saldo < costo;
    });
}

const ESTADO_CANJE = { pendiente: 'Pendiente de entrega', entregada: 'Entregada', cancelada: 'Cancelada' };

function pintarCanjes() {
    $('mis-canjes').hidden = !datos.canjes.length;
    $('mis-canjes').querySelector('ul').replaceChildren(...datos.canjes.map((c) => el('li', {},
        el('div', {}, el('strong', {}, c.nombre), el('small', {}, `${c.folio} · ${ESTADO_CANJE[c.estado]}`)),
        el('button', { type: 'button', class: 'btn-theme', onclick: () => mostrarComprobante(c) }, 'Ver'))));
}

function pintar() {
    if (!datos) return;
    // Sin cambios no se redibuja: no se pierde el foco ni la selección.
    const nueva = JSON.stringify([datos.tabla, datos.canjes, datos.jugadores, conectado]);
    if (nueva === firma) return;
    firma = nueva;
    pintarMisDatos();
    pintarTabla();
    pintarLicencias();
    pintarCanjes();
    podio.actualizar(datos.podio);
}

/* ---------- Canje ---------- */

const dialogo = $('dialogo');

function abrirDialogo(...contenido) {
    dialogo.replaceChildren(...contenido);
    if (!dialogo.open) dialogo.showModal();
}

/** Identificador de la petición. randomUUID no existe sobre HTTP en la red local. */
const nuevaSolicitud = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    (b) => b.toString(16).padStart(2, '0')).join('');

function confirmarCanje(clave) {
    const l = licencias[clave];
    const saldo = datos.yo.bp;
    const solicitud = nuevaSolicitud();       // los reintentos de este diálogo cobran una sola vez
    const mensaje = el('p', { class: 'rk-error', role: 'alert' });
    const cancelar = el('button', { type: 'button', class: 'btn-theme', onclick: () => dialogo.close() }, 'Cancelar');
    const aceptar = el('button', { type: 'button', class: 'btn-action primary' }, `Canjear por ${numero(l.costo)} BP`);

    aceptar.addEventListener('click', async () => {
        aceptar.disabled = cancelar.disabled = true;
        mensaje.textContent = '';
        try {
            const respuesta = await pedir({
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usuario_id: usuario, licencia: clave, solicitud }),
            }, '?accion=canjear');
            version++;
            datos = respuesta;
            pintar();
            mostrarComprobante(respuesta.comprobante, true);
        } catch (error) {
            mensaje.textContent = ERRORES[error.message];
            aceptar.disabled = cancelar.disabled = false;
            refrescar();
        }
    });

    abrirDialogo(
        el('h2', { id: 'dialogo-titulo' }, 'Confirmar canje'),
        el('p', {}, `Vas a canjear ${l.nombre}.`),
        el('dl', { class: 'rk-recibo' },
            fila('Saldo actual', `${numero(saldo)} BP`),
            fila('Costo', `−${numero(l.costo)} BP`),
            fila('Saldo después', `${numero(saldo - l.costo)} BP`)),
        mensaje,
        el('div', { class: 'rk-botones' }, cancelar, aceptar));
}

const fila = (titulo, valor) => el('div', {}, el('dt', {}, titulo), el('dd', {}, valor));

function mostrarComprobante(c, recien = false) {
    const fecha = new Date(c.fecha * 1000).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' });
    const yo = datos.yo;
    abrirDialogo(
        el('span', { class: 'rk-sello', 'aria-hidden': 'true' }, el('i', { class: 'ri-verified-badge-fill' })),
        el('h2', { id: 'dialogo-titulo' }, recien ? 'Canje registrado' : 'Comprobante de canje'),
        el('button', { type: 'button', class: 'rk-folio', 'data-copiar': c.folio, title: 'Copiar folio' },
            el('span', {}, c.folio), el('i', { class: 'ri-file-copy-line', 'aria-hidden': 'true' })),
        el('dl', { class: 'rk-recibo' },
            fila('Licencia', c.nombre),
            fila('Jugador', yo ? `@${yo.username} · ${yo.player_id}` : ''),
            fila('Fecha', fecha),
            fila('BP canjeados', numero(c.costo)),
            fila('Saldo tras el canje', `${numero(c.saldo)} BP`),
            fila('Estado', ESTADO_CANJE[c.estado])),
        c.estado === 'pendiente' ? el('p', { class: 'rk-nota' },
            'Presenta este folio al administrador del curso para recibir tu licencia. El canje no la activa automáticamente.') : null,
        el('div', { class: 'rk-botones' },
            el('button', { type: 'button', class: 'btn-theme', onclick: () => window.print() },
                el('i', { class: 'ri-printer-line', 'aria-hidden': 'true' }), 'Imprimir'),
            el('button', { type: 'button', class: 'btn-action primary', onclick: () => dialogo.close() }, 'Listo')));
}

document.querySelectorAll('[data-licencia] button').forEach((boton) => {
    boton.addEventListener('click', () => confirmarCanje(boton.closest('[data-licencia]').dataset.licencia));
});

document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescar(); });
window.addEventListener('online', refrescar);
window.addEventListener('offline', refrescar);
window.addEventListener('pageshow', (ev) => { if (ev.persisted) refrescar(); });

pintar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/AppCurso/sw.js').catch(() => {});
refrescar();
