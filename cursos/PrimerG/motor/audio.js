// Efectos sintetizados con Web Audio API (sin archivos externos).

const LLAVE = 'pf:audio:silencio';
let contexto = null;
let silencio = false;
try { silencio = localStorage.getItem(LLAVE) === '1'; } catch { /* sin almacenamiento */ }

/** iOS solo permite audio si el contexto se activa durante un gesto del usuario. */
function activar() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!contexto) contexto = new AC();
    if (contexto.state !== 'running') contexto.resume().catch(() => {});
}
['pointerdown', 'touchend', 'keydown'].forEach((ev) =>
    document.addEventListener(ev, activar, { capture: true, passive: true }));

function nota(frecuencia, inicio, duracion, { tipo = 'sine', volumen = 0.08, destino } = {}) {
    const t = contexto.currentTime + inicio;
    const osc = contexto.createOscillator();
    const gan = contexto.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(frecuencia, t);
    if (destino) osc.frequency.exponentialRampToValueAtTime(destino, t + duracion);
    gan.gain.setValueAtTime(0.0001, t);
    gan.gain.exponentialRampToValueAtTime(volumen, t + 0.01);
    gan.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
    osc.connect(gan).connect(contexto.destination);
    osc.start(t);
    osc.stop(t + duracion + 0.02);
}

const EFECTOS = {
    toque:    () => nota(880, 0, 0.06, { tipo: 'triangle', volumen: 0.05 }),
    quitar:   () => nota(440, 0, 0.07, { tipo: 'triangle', volumen: 0.05 }),
    acierto:  () => [523, 659, 988].forEach((f, i) => nota(f, i * 0.08, 0.18, { tipo: 'triangle' })),
    fallo:    () => nota(220, 0, 0.35, { tipo: 'sawtooth', volumen: 0.06, destino: 90 }),
    victoria: () => [523, 659, 784, 1047, 1319].forEach((f, i) => nota(f, i * 0.1, 0.3, { tipo: 'triangle' })),
    colapso:  () => [300, 220, 150].forEach((f, i) => nota(f, i * 0.18, 0.3, { tipo: 'square', volumen: 0.04 })),
};

export function sonar(nombre) {
    if (silencio) return;
    activar();
    if (contexto) EFECTOS[nombre]?.();
}

export const estaSilenciado = () => silencio;

export function conectarBotonSilencio(boton, alCambiar) {
    const pintar = () => {
        boton.querySelector('i').className = silencio ? 'ri-volume-mute-line' : 'ri-volume-up-line';
        boton.setAttribute('aria-pressed', String(silencio));
        const texto = silencio ? 'Activar voz y sonido' : 'Silenciar voz y sonido';
        boton.setAttribute('aria-label', texto);
        boton.title = texto;
    };
    boton.addEventListener('click', () => {
        silencio = !silencio;
        try { localStorage.setItem(LLAVE, silencio ? '1' : '0'); } catch { /* ignorar */ }
        pintar();
        sonar('toque');
        alCambiar?.(silencio);
    });
    pintar();
}
