// Arena 1v1: sigue la batalla por polling (cada 2 s) y dibuja el duelo y el veredicto.
// El navegador no conoce las soluciones: envía lo elegido y PHP califica.
// La narración y la música son locales: cada jugador oye lo suyo en su propio dispositivo.

import { pedirArena, mensajeArena, iniciales, retar, abrirPanel } from '/AppCurso/scripts/arena-presencia.js';
import { crearProgreso } from './progreso.js';
import { MECANICAS } from './retos.js';
import { sonar, conectarBotonSilencio, estaSilenciado } from './audio.js';
import { crearNarrador } from './voz.js';
import { prosaHablada, codigoHablado } from './dictado.js';
import { crearMusica } from './musica.js';
import { crearNucleoArena } from './arena-nucleo.js';
import { el, resaltar } from './dom.js';

const INTERVALO_MS = 2000;
const INTERVALO_CIERRE_MS = 700;       // esperando el veredicto o el arranque
const MAPA = '/AppCurso/cursos/PrimerG/mapa1.php';
const RANKING = '/AppCurso/clasificacion.php';

const $ = (id) => document.getElementById(id);
const usuario = Number(document.body.dataset.usuario);
let batallaId = Number(new URLSearchParams(location.search).get('id')) || 0;

const progreso = crearProgreso({ usuarioId: usuario, catalogo: [] });
window.pfProgreso = progreso;          // lo reutiliza el indicador de red del encabezado

// El mecanismo táctil usa "bug" para el detector de anomalía.
const mecanicaDe = (tipo) => MECANICAS[tipo === 'anomalia' ? 'bug' : tipo];

let batalla = null;           // último estado recibido
let desfase = 0;              // reloj del servidor - reloj local
let mejorViaje = Infinity;
let reloj = null;
let tictac = null;
let turno = 0;                // orden de las peticiones
let aplicado = 0;
let retoPintado = -1;
let mecanica = null;
let enviando = false;
let finalizada = false;
let rivalAvance = null;
let nucleo = null;
let ultimoSegundo = null;
let firmaAviso = '';
let dictado = [];             // lo que repite el botón «Repetir lectura»
let aviso10 = false;

const ahoraServidor = () => Date.now() + desfase;

/* ---------- Voz y música ---------- */

const herramientas = $('herramientas');
const btnRepetir = $('btn-repetir');
const musica = crearMusica({ boton: $('btn-musica'), deslizador: $('musica-volumen') });
const narrador = crearNarrador({
    silenciado: estaSilenciado, visor: herramientas, invitacion: $('btn-escuchar'),
    alHablar: (activo) => musica.atenuar(activo),
});

function pintarRepetir() {
    btnRepetir.hidden = !narrador.disponible;
    btnRepetir.disabled = !dictado.length || estaSilenciado();
}

/** Lectura principal: reemplaza a la anterior y queda disponible para repetirse. */
function narrar(frases) {
    dictado = frases;
    pintarRepetir();
    narrador.leer(frases);
}

/** Aviso breve del duelo: solo si no interrumpe un reto que se está leyendo. */
function anunciar(frase) {
    if (!narrador.ocupado()) narrador.leer([frase]);
}

/** La barra de audio acompaña a la vista activa. */
function ubicarHerramientas(nombre) {
    if (nombre === 'duelo') $('escena').before(herramientas);
    else if (nombre === 'aviso') $('aviso').append(herramientas);
    else $('veredicto').querySelector('.veredicto-cabeza').append(herramientas);
}

/* ---------- Avisos de pantalla completa ---------- */

function vista(nombre) {
    if (nombre !== 'aviso') firmaAviso = '';
    $('aviso').hidden = nombre !== 'aviso';
    $('duelo').hidden = nombre !== 'duelo';
    $('veredicto').hidden = nombre !== 'veredicto';
    ubicarHerramientas(nombre);
}

const enlaceMapa = () => el('a', { class: 'btn secundario', href: MAPA }, 'Volver al mapa');
const botonRivales = () => el('button', {
    type: 'button', class: 'btn primario', 'data-abrir-arena': true, onclick: () => abrirPanel(true),
}, el('i', { class: 'ri-group-line', 'aria-hidden': 'true' }), 'Elegir rival');

function avisar(titulo, texto, { icono = 'ri-sword-line', botones = [] } = {}) {
    // El polling repite el mismo aviso: no se redibuja para no robar el foco ni el toque.
    const firma = `${titulo}|${texto}`;
    if (firma === firmaAviso) return;
    $('aviso-icono').className = icono;
    $('aviso-titulo').textContent = titulo;
    $('aviso-texto').textContent = texto;
    $('aviso-botones').replaceChildren(...botones);
    vista('aviso');
    firmaAviso = firma;
    narrar([prosaHablada(titulo), prosaHablada(texto)]);
}

/* ---------- Comunicación ---------- */

function programar(ms) {
    clearTimeout(reloj);
    if (!finalizada) reloj = setTimeout(consultar, ms);
}

function proximoIntervalo() {
    if (!batalla || batalla.estado !== 'en_curso') return INTERVALO_MS;
    const ahora = ahoraServidor();
    if (ahora >= batalla.fin_ms || (batalla.yo.terminado && batalla.rival.terminado)) return INTERVALO_CIERRE_MS;
    // Justo antes de arrancar se pregunta al instante del inicio.
    const falta = batalla.inicio_ms - ahora;
    if (falta > 0) return Math.min(INTERVALO_MS, falta + 60);
    if (!batalla.reto && !batalla.yo.terminado) return INTERVALO_CIERRE_MS;
    // El último sondeo cae justo cuando acaba el tiempo.
    return Math.min(INTERVALO_MS, Math.max(INTERVALO_CIERRE_MS, batalla.fin_ms - ahora + 60));
}

/** Ejecuta una petición y aplica su estado solo si no llegó otro más reciente. */
async function pedir(accion, datos) {
    const numero = ++turno;
    const salida = Date.now();
    const respuesta = await pedirArena(accion, datos);
    const llegada = Date.now();
    const nueva = respuesta.batalla;
    if (nueva?.ahora_ms) {
        // La muestra con el viaje más corto es la más precisa.
        const viaje = llegada - salida;
        if (viaje <= mejorViaje + 40) {
            mejorViaje = Math.min(mejorViaje, viaje);
            desfase = nueva.ahora_ms - (salida + viaje / 2);
        }
    }
    if (numero > aplicado && !finalizada) {
        aplicado = numero;
        aplicar(nueva);
    }
    return respuesta;
}

async function consultar() {
    if (finalizada) return;
    clearTimeout(reloj);
    try {
        await pedir('estado_batalla', batallaId ? { batalla_id: batallaId } : {});
        $('centro-estado').classList.remove('sin-red');
        programar(proximoIntervalo());
    } catch (error) {
        if (error.http === 404) {
            finalizada = true;
            musica.detener();
            avisar('Batalla no encontrada', 'Esta batalla no existe o no participas en ella.',
                { icono: 'ri-error-warning-line', botones: [botonRivales(), enlaceMapa()] });
        } else if (error.http === 401 || error.clave === 'usuario') {
            finalizada = true;
            musica.detener();
            avisar('Sesión terminada', mensajeArena(error.clave), {
                icono: 'ri-lock-2-line',
                botones: [el('a', { class: 'btn primario', href: '/AppCurso/Navegaciones/login/login.php' }, 'Entrar')],
            });
        } else {
            if (!batalla) {
                avisar('Sin conexión', 'La Arena necesita conexión con el servidor. Reintentando…',
                    { icono: 'ri-wifi-off-line', botones: [enlaceMapa()] });
            } else {
                $('centro-estado').textContent = 'Reconectando…';
                $('centro-estado').classList.add('sin-red');
            }
            programar(INTERVALO_MS);
        }
    }
}

/* ---------- Estado ---------- */

function aplicar(nueva) {
    if (!nueva) {
        musica.detener();               // sin batalla no hay ambiente de duelo
        avisar('No tienes ninguna batalla activa',
            'Elige a un compañero en línea y rétalo: 3 retos, 60 segundos y respuestas ocultas hasta el final.',
            { botones: [botonRivales(), enlaceMapa()] });
        return;
    }
    if (!batallaId) {
        batallaId = nueva.id;
        history.replaceState(null, '', `?id=${batallaId}`);
    }
    batalla = nueva;
    if (nueva.estado === 'rechazada') musica.detener();
    else musica.iniciar();

    if (nueva.estado === 'pendiente') {
        avisar('Esperando al rival', `${nueva.rival.nombre} aún no responde la invitación.`,
            { icono: 'ri-hourglass-line', botones: [enlaceMapa()] });
    } else if (nueva.estado === 'rechazada') {
        finalizada = true;
        avisar('El duelo no se realizó', 'La invitación fue rechazada, cancelada o venció.',
            { icono: 'ri-close-circle-line', botones: [botonRivales(), enlaceMapa()] });
    } else if (nueva.estado === 'finalizada') {
        finalizada = true;
        pintarVeredicto(nueva);
    } else {
        pintarDuelo(nueva);
    }
}

/* ---------- Duelo ---------- */

function montarDuelo(b) {
    vista('duelo');
    nucleo ??= crearNucleoArena($('arena-canvas'), $('centro'));
    $('yo-avatar').textContent = iniciales(b.yo.nombre);
    $('yo-nombre').textContent = b.yo.nombre;
    $('rival-avatar').textContent = iniciales(b.rival.nombre);
    $('rival-nombre').textContent = b.rival.nombre;
    tictac ??= setInterval(pintarReloj, 100);
}

/** Cuántos retos respondió el rival: es lo único que el servidor revela de él. */
const avanceRival = (b) => (b.rival.terminado ? b.total : Number(b.rival.reto_actual.split('/')[0]) - 1);

function pintarDuelo(b) {
    if ($('duelo').hidden) montarDuelo(b);
    const mios = b.yo.respondidos;
    const suyos = avanceRival(b);
    const empezo = ahoraServidor() >= b.inicio_ms;

    $('yo-reto').textContent = b.yo.terminado ? 'Completado' : `Reto ${mios + 1}/${b.total}`;
    $('yo-pasos').replaceChildren(...Array.from({ length: b.total }, (_, i) =>
        el('span', { class: `paso${i < mios ? ' hecho' : i === mios ? ' actual' : ''}` })));

    $('rival-reto').textContent = b.rival.terminado ? 'Completado' : `Reto ${b.rival.reto_actual}`;
    const conexion = !b.rival.presente ? 'Entrando a la arena…' : b.rival.conectado ? 'En línea' : 'Sin señal';
    $('rival-conexion').textContent = conexion;
    $('rival-conexion').className = b.rival.presente && b.rival.conectado ? 'activo' : '';

    if (rivalAvance !== suyos) {
        $('rival-tarjetas').replaceChildren(...Array.from({ length: b.total }, (_, i) => {
            const sellada = i < suyos;
            const actual = i === suyos;
            return el('li', { class: sellada ? 'sellada' : actual ? 'actual' : '' },
                el('i', { class: sellada ? 'ri-lock-2-line' : actual ? 'ri-loader-4-line' : 'ri-more-line', 'aria-hidden': 'true' }),
                el('div', {},
                    el('small', {}, `Reto ${i + 1}`),
                    el('span', {}, sellada ? '[ Respuesta encriptada hasta finalizar ]' : actual ? 'Resolviendo…' : 'En espera'),
                    el('code', { 'aria-hidden': 'true' }, sellada ? '▓▒░▓▓▒░▒▓░▓▒' : '············')));
        }));
        if (rivalAvance !== null && suyos > rivalAvance) {
            nucleo.destello('rival');
            sonar('quitar');
            anunciar(`${b.rival.nombre} selló su reto ${suyos}.`);
        }
        rivalAvance = suyos;
    }

    nucleo.estado(!empezo ? 'espera' : mios > suyos ? 'ventaja' : mios < suyos ? 'atras' : 'empate');

    if (b.reto) {
        pintarReto(b.reto);
    } else if (b.yo.terminado) {
        esperar('ri-lock-2-line', 'Respuestas selladas', b.rival.terminado
            ? 'Ambos terminaron. Calculando el veredicto…'
            : `Esperando a ${b.rival.nombre}…`);
    } else if (!empezo) {
        esperar('ri-hourglass-line', 'Prepárate', b.rival.presente
            ? 'El primer reto aparece al terminar la cuenta regresiva.'
            : `Esperando a que ${b.rival.nombre} entre a la arena…`);
    }
    pintarReloj();
}

function esperar(icono, titulo, texto) {
    const firma = `${titulo}|${texto}`;
    $('acciones').hidden = true;
    mecanica = null;
    retoPintado = -1;
    if ($('escena').dataset.firma === firma) return;
    $('escena').dataset.firma = firma;
    $('yo-mensaje').textContent = '';
    $('escena').replaceChildren(el('div', { class: 'lado-espera' },
        el('i', { class: icono, 'aria-hidden': 'true' }), el('h2', {}, titulo), el('p', {}, texto)));
    narrar([`${titulo}.`, prosaHablada(texto)]);
}

function pintarReto(reto, { leer = true } = {}) {
    if (reto.indice === retoPintado) return;      // no se pierde lo que se está eligiendo
    retoPintado = reto.indice;
    delete $('escena').dataset.firma;
    $('yo-mensaje').textContent = '';
    const tipo = mecanicaDe(reto.tipo);
    const raiz = el('div', {});
    const contenedor = el('article', { class: 'reto' },
        el('p', { class: 'etiqueta' }, tipo.nombre),
        el('h2', {}, reto.titulo),
        el('p', { class: 'consigna' }, reto.consigna),
        raiz,
        el('p', { class: 'pista' }, tipo.pista));
    $('escena').replaceChildren(contenedor);
    $('escena').scrollTop = 0;
    $('acciones').hidden = false;
    mecanica = null;
    mecanica = tipo.montar(reto, raiz, pintarBotones);
    pintarBotones();
    if (leer) {
        narrar([`Reto ${reto.indice + 1} de ${batalla.total}.`, `${prosaHablada(reto.titulo)}.`,
            prosaHablada(reto.consigna), ...mecanica.narrar()]);
    }
}

function pintarBotones() {
    $('btn-sellar').disabled = enviando || !mecanica?.listo() || ahoraServidor() >= (batalla?.fin_ms ?? 0);
    $('btn-limpiar').disabled = enviando;
}

async function sellar() {
    if (enviando || !mecanica?.listo() || retoPintado < 0) return;
    enviando = true;
    pintarBotones();
    const indice = retoPintado;
    $('yo-mensaje').textContent = 'Sellando respuesta…';
    $('escena').classList.add('enviando');
    try {
        const respuesta = mecanica.respuesta();
        nucleo.destello('yo');
        sonar('toque');                      // "sellada": no revela si fue correcta
        await pedir('enviar_respuesta', { batalla_id: batallaId, indice, respuesta });
    } catch (error) {
        if (error.clave === 'tiempo') {
            $('yo-mensaje').textContent = 'Se agotó el tiempo.';
        } else {
            $('yo-mensaje').textContent = `${mensajeArena(error.clave)} Toca «Sellar» para reintentar.`;
        }
    } finally {
        enviando = false;
        $('escena').classList.remove('enviando');
        if (mecanica) pintarBotones();
        if (!finalizada) consultar();
    }
}

function pintarReloj() {
    const b = batalla;
    if (!b || b.estado !== 'en_curso' || finalizada) return;
    const ahora = ahoraServidor();
    const duracion = b.duracion * 1000;
    const antes = ahora < b.inicio_ms;
    const resto = antes ? b.inicio_ms - ahora : Math.max(0, b.fin_ms - ahora);
    const segundos = Math.ceil(resto / 1000);
    const apurado = !antes && segundos <= 10 && segundos > 0;

    $('reloj-valor').textContent = String(segundos);
    $('reloj-unidad').textContent = antes ? 'inicia' : 'seg';
    $('reloj-arco').style.strokeDashoffset = String(antes ? 0 : 100 - (resto / duracion) * 100);
    $('centro').classList.toggle('previo', antes);
    nucleo.apurar(apurado);

    if (!$('centro-estado').classList.contains('sin-red')) {
        const dif = b.yo.respondidos - avanceRival(b);
        const texto = antes ? 'Preparando duelo' : !resto ? 'Calculando veredicto…'
            : dif > 0 ? 'Vas adelante' : dif < 0 ? 'Rival adelante' : 'Empate en avance';
        if ($('centro-estado').textContent !== texto) $('centro-estado').textContent = texto;
    }
    if (apurado && segundos !== ultimoSegundo) sonar('toque');
    ultimoSegundo = segundos;
    if (apurado && !aviso10 && !b.yo.terminado) {
        aviso10 = true;
        anunciar('Quedan diez segundos.');
    }

    if (!resto && !antes && mecanica) {
        $('escena').querySelectorAll('button').forEach((boton) => { boton.disabled = true; });
        mecanica = null;
        $('acciones').hidden = true;
        $('yo-mensaje').textContent = 'Tiempo agotado. Las respuestas sin sellar no cuentan.';
        narrar(['Tiempo agotado. Las respuestas sin sellar no cuentan.']);
        consultar();
    }
}

/* ---------- Veredicto ---------- */

const DESENLACES = {
    victoria: { titulo: 'Victoria', icono: 'ri-trophy-fill', sonido: 'victoria' },
    empate: { titulo: 'Empate', icono: 'ri-scales-3-line', sonido: 'acierto' },
    derrota: { titulo: 'Derrota', icono: 'ri-shield-cross-line', sonido: 'colapso' },
};
const segundosTexto = (ms) => `${(ms / 1000).toFixed(1)} s`;

function explicarResultado({ yo, rival, resultado }) {
    if (!yo.respondidos) return 'No sellaste ninguna respuesta, así que esta batalla no otorga BP.';
    if (yo.aciertos !== rival.aciertos) return `${yo.aciertos} aciertos contra ${rival.aciertos}.`;
    if (resultado.desenlace === 'empate') return `Mismos aciertos (${yo.aciertos}) y tiempos prácticamente iguales.`;
    return `Mismos aciertos (${yo.aciertos}): decidió la velocidad.`;
}

/** Resumen hablado del veredicto: resultado, marcador y la solución de cada reto. */
function dictarVeredicto(b) {
    const { yo, rival, resultado } = b;
    const estado = (r) => (!r.respondido ? 'sin respuesta' : r.correcto ? 'correcta' : 'incorrecta');
    return [
        `Veredicto final: ${DESENLACES[resultado.desenlace].titulo}.`,
        `Ganaste ${yo.bp} puntos de batalla.`,
        prosaHablada(explicarResultado(b)),
        `Tú: ${yo.aciertos} de ${b.total} aciertos. ${prosaHablada(rival.nombre)}: ${rival.aciertos} de ${b.total}.`,
        ...resultado.retos.flatMap((r, i) => [
            `Reto ${i + 1}, ${prosaHablada(r.titulo)}.`,
            prosaHablada(r.consigna),
            `Tu respuesta: ${estado(r.yo)}. Rival: ${estado(r.rival)}.`,
            'Solución:',
            ...r.solucion.split('\n').filter((l) => l.trim()).map((l) => `${codigoHablado(l)}.`),
            r.explicacion ? prosaHablada(r.explicacion) : null,
        ].filter(Boolean)),
    ];
}

/** Código coloreado, línea por línea. */
const bloqueCodigo = (texto) => el('pre', { class: 'arena-codigo' },
    ...texto.split('\n').flatMap((linea, i) => [i ? '\n' : '', resaltar(linea)]));

function columnaRespuesta(nombre, r) {
    const clase = !r.respondido ? 'vacia' : r.correcto ? 'bien' : 'mal';
    const icono = !r.respondido ? 'ri-indeterminate-circle-line' : r.correcto ? 'ri-checkbox-circle-fill' : 'ri-close-circle-fill';
    const estado = !r.respondido ? 'Sin respuesta' : r.correcto ? 'Correcta' : 'Incorrecta';
    return el('div', { class: `respuesta ${clase}` },
        el('p', { class: 'respuesta-quien' }, el('strong', {}, nombre),
            el('span', {}, el('i', { class: icono, 'aria-hidden': 'true' }), `${estado}${r.respondido ? ` · ${segundosTexto(r.ms)}` : ''}`)),
        r.respondido ? bloqueCodigo(r.texto) : el('p', { class: 'respuesta-nada' }, 'No se selló a tiempo.'));
}

function pintarVeredicto(b) {
    clearInterval(tictac);
    clearTimeout(reloj);
    nucleo?.liberar();
    const { resultado, yo, rival } = b;
    const d = DESENLACES[resultado.desenlace];

    const marcador = (quien, p, gana, tono = '') => el('div', { class: gana ? 'marcador-lado gana' : 'marcador-lado' },
        el('span', { class: `arena-avatar ${tono}`, 'aria-hidden': 'true' }, iniciales(quien)),
        el('strong', { class: 'marcador-nombre' }, quien),
        el('b', {}, `${p.aciertos}/${b.total}`),
        el('small', {}, p.respondidos ? `aciertos · ${segundosTexto(p.tiempo_ms)}` : 'sin respuestas'),
        el('span', { class: 'marcador-bp' }, `+${p.bp} BP`));

    const revancha = el('button', { type: 'button', id: 'btn-revancha', class: 'btn primario', 'data-abrir-arena': true },
        el('i', { class: 'ri-refresh-line', 'aria-hidden': 'true' }), 'Pedir revancha');
    revancha.addEventListener('click', async () => {
        revancha.disabled = true;
        const enviada = await retar({ id: rival.id, nombre: rival.nombre });
        if (enviada) revancha.lastChild.textContent = 'Revancha enviada';
        // Pasado el plazo de la invitación se puede volver a intentar.
        setTimeout(() => {
            revancha.disabled = false;
            revancha.lastChild.textContent = 'Pedir revancha';
        }, enviada ? 20000 : 3000);
    });

    $('veredicto').replaceChildren(
        el('header', { class: `veredicto-cabeza panel ${resultado.desenlace}` },
            el('span', { class: 'veredicto-icono' }, el('i', { class: d.icono, 'aria-hidden': 'true' })),
            el('h2', {}, d.titulo),
            el('p', { class: 'veredicto-bp' }, `+${yo.bp} BP`,
                resultado.desenlace === 'derrota' && yo.bp ? el('small', {}, ' por participar') : null),
            el('p', { class: 'veredicto-motivo' }, explicarResultado(b)),
            el('div', { class: 'marcador' },
                marcador(yo.nombre, yo, resultado.desenlace === 'victoria'),
                el('span', { class: 'marcador-vs', 'aria-hidden': 'true' }, 'VS'),
                marcador(rival.nombre, rival, resultado.desenlace === 'derrota', 'rival'))),
        ...resultado.retos.map((r, i) => el('article', { class: 'desglose panel' },
            el('p', { class: 'etiqueta' }, `Reto ${i + 1} · ${mecanicaDe(r.tipo).nombre}`),
            el('h3', {}, r.titulo),
            el('p', { class: 'consigna' }, r.consigna),
            // En "completar" y "anomalía" el código ya aparece dentro de las respuestas.
            r.tipo === 'salida' ? bloqueCodigo(r.codigo.join('\n')) : null,
            el('div', { class: 'comparativa' }, columnaRespuesta('Tú', r.yo), columnaRespuesta(rival.nombre, r.rival)),
            el('div', { class: 'solucion' },
                el('p', {}, el('i', { class: 'ri-lightbulb-line', 'aria-hidden': 'true' }), 'Solución'),
                bloqueCodigo(r.solucion),
                r.explicacion ? el('p', { class: 'explicacion' }, r.explicacion) : null))),
        el('div', { class: 'veredicto-botones' }, enlaceMapa(),
            el('a', { class: 'btn secundario', href: RANKING },
                el('i', { class: 'ri-trophy-line', 'aria-hidden': 'true' }), 'Ver clasificación'),
            revancha));
    vista('veredicto');
    $('veredicto').scrollTop = 0;
    $('veredicto').focus({ preventScroll: true });
    sonar(d.sonido);
    narrar(dictarVeredicto(b));
}

/* ---------- Eventos ---------- */

$('btn-sellar').addEventListener('click', sellar);
$('btn-limpiar').addEventListener('click', () => {
    if (enviando || retoPintado < 0 || !batalla?.reto) return;
    retoPintado = -1;
    pintarReto(batalla.reto, { leer: false });
});
btnRepetir.addEventListener('click', () => narrador.leer(dictado, { gesto: true }));
conectarBotonSilencio($('btn-silencio'), (silenciado) => {
    pintarRepetir();
    if (silenciado) narrador.callar();
    else narrador.leer(dictado, { gesto: true });
});
document.addEventListener('keydown', (ev) => {
    if (!mecanica || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest('.navbar, .arena-panel, .arena-avisos, .arena-herramientas')) return;
    if (ev.key === 'Enter') {
        if (!ev.target.closest('button, a')) sellar();
    } else if (ev.key === 'Backspace' || /^[1-9]$/.test(ev.key)) {
        ev.preventDefault();
        if (!enviando) mecanica.tecla?.(ev.key === 'Backspace' ? ev.key : Number(ev.key));
    }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !finalizada) consultar(); });
window.addEventListener('online', () => { if (!finalizada) consultar(); });
window.addEventListener('pageshow', (ev) => { if (ev.persisted && !finalizada) consultar(); });

pintarRepetir();
musica.iniciar();             // si el autoplay está bloqueado, arranca con el primer toque
consultar();
