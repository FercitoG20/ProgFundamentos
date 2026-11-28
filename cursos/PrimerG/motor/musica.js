// Música ambiental de la Arena (music/Heartbeat.mp3), en bucle y propia de cada dispositivo.
// El volumen pasa por Web Audio porque Safari en iOS ignora audio.volume.
// Si el navegador bloquea el autoplay, arranca con el primer toque o tecla.

const PISTA = '/AppCurso/music/Heartbeat.mp3';
const LLAVE = 'pf:arena:musica';
export const VOLUMEN_INICIAL = 0.14;
const VOLUMEN_CON_VOZ = 0.05;
const VOLUMEN_MAXIMO = 0.4;
const ESPERA_SUBIDA_MS = 350;      // evita que el volumen "rebote" entre dos frases

function leerPreferencia() {
    try {
        const guardada = JSON.parse(localStorage.getItem(LLAVE));
        const volumen = Number(guardada?.volumen);
        return {
            encendida: guardada?.encendida !== false,
            volumen: volumen >= 0 && volumen <= VOLUMEN_MAXIMO ? volumen : VOLUMEN_INICIAL,
        };
    } catch {
        return { encendida: true, volumen: VOLUMEN_INICIAL };
    }
}

export function crearMusica({ boton, deslizador }) {
    const preferencia = leerPreferencia();
    const audio = new Audio();
    audio.loop = true;
    audio.preload = preferencia.encendida ? 'auto' : 'none';
    audio.src = PISTA;

    let contexto = null;
    let ganancia = null;
    let atenuada = false;
    let detenida = false;        // pantallas sin batalla: no suena aunque esté encendida
    let relojSubida = 0;

    const guardar = () => {
        try { localStorage.setItem(LLAVE, JSON.stringify(preferencia)); } catch { /* solo esta visita */ }
    };

    /** Con voz baja a 0.05; si el jugador eligió menos volumen, baja en la misma proporción. */
    const objetivo = () => (atenuada
        ? Math.min(VOLUMEN_CON_VOZ, preferencia.volumen * (VOLUMEN_CON_VOZ / VOLUMEN_INICIAL))
        : preferencia.volumen);

    function ajustar() {
        if (!ganancia) {
            audio.volume = objetivo();
            return;
        }
        const ahora = contexto.currentTime;
        ganancia.gain.cancelScheduledValues(ahora);
        ganancia.gain.setTargetAtTime(objetivo(), ahora, 0.08);
    }

    function conectar() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (contexto || !AC) return;
        contexto = new AC();
        ganancia = contexto.createGain();
        ganancia.gain.value = objetivo();
        contexto.createMediaElementSource(audio).connect(ganancia).connect(contexto.destination);
        contexto.addEventListener('statechange', pintar);
    }

    const sonando = () => !audio.paused && (!contexto || contexto.state === 'running');

    function pintar() {
        const { encendida } = preferencia;
        boton.querySelector('span').textContent = encendida ? 'ON' : 'OFF';
        boton.querySelector('i').className = encendida ? 'ri-music-2-fill' : 'ri-music-2-line';
        boton.setAttribute('aria-pressed', String(encendida));
        boton.classList.toggle('esperando', encendida && !detenida && !sonando());
        const texto = !encendida ? 'Activar música' : sonando() ? 'Silenciar música' : 'Toca para iniciar la música';
        boton.setAttribute('aria-label', texto);
        boton.title = texto;
        deslizador.disabled = !encendida;
    }

    /** Todo ocurre sin esperas: iOS solo permite iniciar audio dentro del propio gesto. */
    function intentar() {
        if (!preferencia.encendida || detenida || document.hidden) return;
        conectar();
        if (contexto && contexto.state !== 'running') contexto.resume().then(pintar).catch(() => {});
        ajustar();
        audio.play()?.then(pintar).catch(pintar);       // bloqueado: se reintenta con el siguiente toque
    }

    function pausar() {
        audio.pause();
        pintar();
    }

    ['pointerdown', 'touchend', 'click', 'keydown'].forEach((tipo) => document.addEventListener(tipo, (ev) => {
        // El botón decide por sí mismo: así el primer toque sobre él no enciende y apaga a la vez.
        if (!boton.contains(ev.target) && !sonando()) intentar();
    }, { capture: true, passive: true }));

    boton.addEventListener('click', () => {
        if (preferencia.encendida && !detenida && !sonando()) {
            intentar();
            return;
        }
        preferencia.encendida = !preferencia.encendida;
        guardar();
        if (preferencia.encendida) intentar();
        else audio.pause();
        pintar();
    });

    deslizador.max = String(VOLUMEN_MAXIMO * 100);
    deslizador.value = String(Math.round(preferencia.volumen * 100));
    deslizador.addEventListener('input', () => {
        preferencia.volumen = Number(deslizador.value) / 100;
        guardar();
        ajustar();
    });

    audio.addEventListener('playing', pintar);
    document.addEventListener('visibilitychange', () => (document.hidden ? pausar() : intentar()));
    window.addEventListener('pagehide', pausar);
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) intentar(); });
    pintar();

    return {
        iniciar() {
            detenida = false;
            if (!sonando()) intentar();
        },
        detener() {
            detenida = true;
            pausar();
        },
        /** Audio ducking: baja mientras habla el narrador. */
        atenuar(activo) {
            clearTimeout(relojSubida);
            const aplicar = () => { atenuada = activo; ajustar(); };
            if (activo) aplicar();
            else relojSubida = setTimeout(aplicar, ESPERA_SUBIDA_MS);
        },
    };
}
