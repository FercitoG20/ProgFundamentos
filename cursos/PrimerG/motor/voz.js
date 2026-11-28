// Narrador en español (Web Speech API) y su visualizador (núcleo 3D en los niveles, barra en la Arena).
// Si el navegador exige un toque antes de hablar, la lectura queda pendiente hasta el primer gesto.

const sintesis = window.speechSynthesis;
const ESPERA_INICIO_MS = 2200;
const PREFERENCIA = ['es-mx', 'es-us', 'es-419', 'es-es'];

export function crearNarrador({ silenciado, visor, invitacion, alHablar }) {
    const disponible = !!sintesis && 'SpeechSynthesisUtterance' in window;
    const barras = [...visor.querySelectorAll('.voz-barras i')];
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let turno = 0;            // invalida los eventos de lecturas anteriores
    let cola = [];            // se conservan: Chrome pierde "onend" si se recolectan
    let pendiente = null;     // frases que esperan un gesto del usuario
    let hablando = false;
    let energia = 0;
    let cuadro = 0;
    let reloj = 0;
    let vigia = 0;

    function elegirVoz() {
        const voces = sintesis.getVoices().filter((v) => /^es([-_]|$)/i.test(v.lang));
        const rango = (v) => {
            const i = PREFERENCIA.indexOf(v.lang.toLowerCase().replace('_', '-'));
            return (i < 0 ? PREFERENCIA.length : i) * 2 + (v.localService ? 0 : 1);
        };
        return voces.sort((a, b) => rango(a) - rango(b))[0] || null;
    }
    if (disponible) sintesis.getVoices();     // la lista de voces se carga de forma diferida

    function animar(ahora) {
        energia *= 0.9;
        barras.forEach((b, i) => {
            const centro = 1 - Math.abs(i - (barras.length - 1) / 2) / barras.length;
            const onda = Math.abs(Math.sin(ahora * 0.008 + i * 0.9) * Math.sin(ahora * 0.0031 + i * 2.1));
            b.style.transform = `scaleY(${Math.min(1, 0.16 + centro * (onda * 0.62 + energia * 0.5))})`;
        });
        cuadro = requestAnimationFrame(animar);
    }

    function visual(activo) {
        if (activo === hablando) return;
        hablando = activo;
        visor.classList.toggle('hablando', activo);
        alHablar?.(activo);
        cancelAnimationFrame(cuadro);
        clearInterval(vigia);
        if (!activo) return;
        if (!quieto) cuadro = requestAnimationFrame(animar);
        // Respaldo por si el navegador no avisa que terminó.
        vigia = setInterval(() => { if (!sintesis.speaking && !sintesis.pending) visual(false); }, 400);
    }

    function invitar(texto, tocable = true) {
        invitacion.hidden = !texto;
        invitacion.disabled = !tocable;
        invitacion.querySelector('span').textContent = texto || '';
    }

    function callar() {
        turno++;
        pendiente = null;
        clearTimeout(reloj);
        invitar(null);
        if (disponible && (sintesis.speaking || sintesis.pending || cola.length)) sintesis.cancel();
        cola = [];
        visual(false);
    }

    /** Dicta las frases en orden. Con gesto=true la petición nace de un toque. */
    function leer(frases, { gesto = false } = {}) {
        callar();
        if (!disponible || silenciado() || !frases.length) return;
        const mio = turno;
        const voz = elegirVoz();
        let empezo = false;

        const bloqueada = () => {
            if (mio !== turno || empezo) return;
            visual(false);
            if (gesto) invitar('Voz no disponible en este equipo', false);
            else {
                pendiente = frases;
                invitar('Toca para escuchar');
            }
        };

        // Frases cortas: algunos navegadores cortan las lecturas largas.
        cola = frases.map((texto, i) => {
            const u = new SpeechSynthesisUtterance(texto);
            u.lang = voz?.lang || 'es-MX';
            if (voz) u.voice = voz;
            u.rate = 1;
            u.onstart = () => {
                if (mio !== turno) return;
                empezo = true;
                pendiente = null;
                clearTimeout(reloj);
                invitar(null);
                visual(true);
                energia = 1;
            };
            u.onboundary = () => { if (mio === turno) energia = 1; };
            u.onend = () => { if (mio === turno && i === frases.length - 1) { cola = []; visual(false); } };
            u.onerror = (ev) => {
                if (mio !== turno || ev.error === 'interrupted' || ev.error === 'canceled') return;
                clearTimeout(reloj);
                if (ev.error === 'not-allowed') gesto = false;
                else gesto = true;
                empezo = false;
                bloqueada();
            };
            return u;
        });
        cola.forEach((u) => sintesis.speak(u));
        reloj = setTimeout(bloqueada, ESPERA_INICIO_MS);
    }

    if (disponible) {
        // El primer toque o tecla desbloquea la voz y dicta lo que estaba pendiente.
        ['click', 'keydown'].forEach((tipo) => document.addEventListener(tipo, () => {
            if (pendiente) leer(pendiente, { gesto: true });
        }, { capture: true }));
        window.addEventListener('pagehide', callar);
        document.addEventListener('visibilitychange', () => { if (document.hidden) callar(); });
    }

    /** Hay una lectura en curso o esperando un toque: un aviso secundario no debe pisarla. */
    const ocupado = () => disponible && (!!pendiente || sintesis.speaking || sintesis.pending);

    return { disponible, leer, callar, ocupado };
}
