// Portada: estado de conexión del hero, visualizadores de cada grado, mini podio con el Top 3, contadores,
// racha y acceso a la Arena. Three.js no se carga al entrar: se pide cuando una sección 3D llega a la pantalla.

import { crearVisualesGrado } from '/AppCurso/scripts/grados-3d.js';
import { crearPodio } from '/AppCurso/cursos/PrimerG/motor/podio-3d.js';

const $ = (id) => document.getElementById(id);
const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const datos = JSON.parse($('portada-datos')?.textContent || '{}');

/* ---------- Conexión en vivo (la anuncia scripts/estado-red.js) ---------- */
const red = $('pt-red');
function pintarRed(enLinea) {
    red.textContent = enLinea ? 'Online' : 'Offline';
    red.classList.toggle('sin-red', !enLinea);
}
window.addEventListener('pf:red', ({ detail }) => pintarRed(navigator.onLine && !['offline', 'guardado'].includes(detail)));
window.addEventListener('online', () => pintarRed(true));
window.addEventListener('offline', () => pintarRed(false));
pintarRed(navigator.onLine);

/* ---------- 3D bajo demanda ---------- */
let three = null;
/** THREE es global. Si no llega a cargar, cada vista muestra su versión plana. */
function cargarThree() {
    three ??= new Promise((listo) => {
        const guion = document.createElement('script');
        guion.src = '/AppCurso/librerias/three.min.js';
        guion.onload = guion.onerror = listo;
        document.head.append(guion);
    });
    return three;
}
function alVerse(nodos, crear) {
    const observador = new IntersectionObserver((entradas) => {
        if (!entradas.some((entrada) => entrada.isIntersecting)) return;
        observador.disconnect();
        cargarThree().then(crear);
    });
    nodos.forEach((nodo) => observador.observe(nodo));
}

const visuales = document.querySelectorAll('[data-visual]');
alVerse(visuales, () => crearVisualesGrado(visuales));
alVerse([$('podio')], () => crearPodio({ contenedor: $('podio'), lienzo: $('podio-canvas'), lista: $('podio-nombres') })
    .actualizar(datos.top || []));

/* ---------- Cifras que suben al aparecer ---------- */
function contar(nodo) {
    const meta = Number(nodo.dataset.contar);
    const inicio = performance.now();
    const paso = (ahora) => {
        const t = Math.min(1, (ahora - inicio) / 1200);
        nodo.textContent = Math.round(meta * (1 - (1 - t) ** 3)).toLocaleString('es-MX');
        if (t < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
}
if (!quieto) document.querySelectorAll('[data-contar]').forEach(contar);

/* ---------- Racha (misma regla que motor/progreso.js, con la fecha local) ---------- */
const semana = $('racha-semana');
if (semana) {
    const clave = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
    const hace = (n) => {
        const f = new Date();
        f.setHours(12, 0, 0, 0);            // al mediodía los cambios de horario no saltan días
        f.setDate(f.getDate() - n);
        return f;
    };
    // Sin lista de días es la vista de ejemplo: se marcan los últimos N.
    const activos = new Set(datos.dias
        ?? Array.from({ length: Number(semana.dataset.ejemplo) }, (_, i) => clave(hace(i))));

    if (datos.dias) {
        let atras = activos.has(clave(hace(0))) ? 0 : 1;
        let racha = 0;
        while (activos.has(clave(hace(atras + racha)))) racha++;
        $('racha-dias').textContent = String(racha);
    }
    for (let i = 6; i >= 0; i--) {
        const fecha = hace(i);
        const activo = activos.has(clave(fecha));
        const dia = document.createElement('li');
        dia.textContent = 'DLMMJVS'[fecha.getDay()];
        dia.className = activo ? 'activo' : '';
        dia.setAttribute('aria-label', `${fecha.toLocaleDateString('es-MX', { weekday: 'long' })}: ${activo ? 'con actividad' : 'sin actividad'}`);
        semana.append(dia);
    }
}

/* ---------- Arena: abre el mismo panel que el botón de la barra ---------- */
document.querySelectorAll('[data-abrir-arena]').forEach((boton) => boton.addEventListener('click', async () => {
    const { abrirPanel } = await import('/AppCurso/scripts/arena-presencia.js');
    abrirPanel(true);
}));
