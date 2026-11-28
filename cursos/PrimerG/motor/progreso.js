// Progreso del alumno: localStorage primero (funciona sin conexión) y sincronización con PHP.

const XP_BASE = 10;
const XP_PRIMER_INTENTO = 5;
export const GRADOS = [1, 2, 3];
const API = '/AppCurso/cursos/PrimerG/guardar_progreso.php';
// El 1er Grado conserva su llave original: nadie pierde lo guardado en el dispositivo.
const llaveDe = (usuarioId, grado) => `pf:nucleos:v1:u${usuarioId}${grado === 1 ? '' : `:g${grado}`}`;

const xpDe = (completados) => Object.values(completados)
    .reduce((total, intentos) => total + XP_BASE + (intentos === 1 ? XP_PRIMER_INTENTO : 0), 0);

/** Servidor + cola local. Ante un conflicto manda el servidor. */
const unir = (estado) => ({
    ...Object.fromEntries(Object.entries(estado.cola.completados).map(([k, v]) => [k, v.intentos])),
    ...estado.servidor.completados,
});

const vacio = () => ({
    servidor: { completados: {}, dias: [] },
    cola: { completados: {}, dias: {} },
    fallos: {},
});

/** Fecha local en formato AAAA-MM-DD. */
export function fechaLocal(fecha = new Date()) {
    const mm = String(fecha.getMonth() + 1).padStart(2, '0');
    const dd = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mm}-${dd}`;
}

export function diaAnterior(dia) {
    const [a, m, d] = dia.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10);
}

export function crearProgreso({ usuarioId, catalogo, grado = 1 }) {
    const llave = llaveDe(usuarioId, grado);
    const llaves = new Set(GRADOS.map((g) => llaveDe(usuarioId, g)));
    const api = grado === 1 ? API : `${API}?grado=${grado}`;
    const oyentes = new Set();
    let respaldo = vacio();       // se usa si localStorage no está disponible
    let enCurso = null;
    let estadoSync = 'pendiente';

    function leer() {
        try {
            const crudo = localStorage.getItem(llave);
            return crudo ? { ...vacio(), ...JSON.parse(crudo) } : respaldo;
        } catch {
            return respaldo;
        }
    }

    function escribir(estado) {
        respaldo = estado;
        try {
            localStorage.setItem(llave, JSON.stringify(estado));
        } catch { /* modo privado o sin espacio: queda en memoria */ }
    }

    const avisar = () => oyentes.forEach((fn) => fn());

    const completados = () => unir(leer());

    function dias() {
        const e = leer();
        return new Set([...e.servidor.dias, ...Object.keys(e.cola.dias)]);
    }

    /**
     * XP de mapa de los tres grados (incluye lo que espera sincronizarse). La Arena otorga BP.
     * De los otros grados vale lo mayor entre lo que dijo el servidor y lo guardado aquí.
     */
    function xp() {
        const delServidor = leer().servidor.xp_grados || {};
        return GRADOS.reduce((total, g) => {
            if (g === grado) return total + xpDe(completados());
            let local = 0;
            try {
                const otro = JSON.parse(localStorage.getItem(llaveDe(usuarioId, g)));
                if (otro) local = xpDe(unir(otro));
            } catch { /* sin almacenamiento: queda el dato del servidor */ }
            return total + Math.max(local, delServidor[g] || 0);
        }, 0);
    }

    /** Días consecutivos con actividad. Se mantiene viva si la última fue ayer. */
    function racha() {
        const activos = dias();
        let dia = fechaLocal();
        if (!activos.has(dia)) dia = diaAnterior(dia);
        let n = 0;
        while (activos.has(dia)) {
            n++;
            dia = diaAnterior(dia);
        }
        return n;
    }

    function hechosEn(isla, hechos) {
        return isla.retos.filter((r) => `${isla.id}-${r.id}` in hechos).length;
    }

    function estadoIsla(id) {
        const hechos = completados();
        const isla = catalogo.find((i) => i.id === id);
        const previa = catalogo.find((i) => i.id === id - 1);
        const total = isla ? isla.retos.length : 0;
        const listos = isla ? hechosEn(isla, hechos) : 0;
        const previaCompleta = !!previa && previa.retos.length > 0
            && hechosEn(previa, hechos) === previa.retos.length;
        const desbloqueada = !!isla && (id === 1 || previaCompleta || listos > 0);
        let estado = 'bloqueada';
        if (desbloqueada) {
            if (total === 0) estado = 'construccion';
            else estado = listos === total ? 'completada' : 'activa';
        }
        return { total, hechos: listos, desbloqueada, estado };
    }

    function marcarDia(estado) {
        const hoy = fechaLocal();
        if (!estado.servidor.dias.includes(hoy)) estado.cola.dias[hoy] = true;
    }

    function fallar(isla, reto) {
        const k = `${isla}-${reto}`;
        if (k in completados()) return;      // en repaso no cuentan
        const e = leer();
        e.fallos[k] = (e.fallos[k] || 0) + 1;
        escribir(e);
    }

    /** Registra un acierto y devuelve la XP ganada (0 si ya estaba completado). */
    function completar(isla, reto) {
        const k = `${isla}-${reto}`;
        const nuevo = !(k in completados());
        const e = leer();
        let ganada = 0;
        if (nuevo) {
            const intentos = (e.fallos[k] || 0) + 1;
            e.cola.completados[k] = { intentos, ts: Math.floor(Date.now() / 1000) };
            ganada = XP_BASE + (intentos === 1 ? XP_PRIMER_INTENTO : 0);
        }
        delete e.fallos[k];
        marcarDia(e);
        escribir(e);
        avisar();
        sincronizar();
        return ganada;
    }

    async function enviar() {
        const antes = leer();
        const claves = Object.keys(antes.cola.completados);
        const diasEnviados = Object.keys(antes.cola.dias);
        const hayCola = claves.length > 0 || diasEnviados.length > 0;
        const control = new AbortController();
        const reloj = setTimeout(() => control.abort(), 8000);

        try {
            const opciones = { credentials: 'same-origin', cache: 'no-store', signal: control.signal };
            if (hayCola) {
                opciones.method = 'POST';
                opciones.headers = { 'Content-Type': 'application/json' };
                opciones.body = JSON.stringify({
                    usuario_id: usuarioId,
                    completados: claves.map((k) => {
                        const [isla, reto] = k.split('-').map(Number);
                        return { isla, reto, ...antes.cola.completados[k] };
                    }),
                    dias: diasEnviados,
                });
            }
            const res = await fetch(api, opciones);
            if (res.status === 401 || res.status === 409) return 'sesion';
            if (!res.ok) return 'error';
            const datos = await res.json();
            if (!datos.ok) return 'error';
            if (datos.usuario_id !== usuarioId) return 'sesion';

            // Se relee: pudo haber aciertos nuevos mientras la petición viajaba.
            const e = leer();
            e.servidor = { completados: datos.completados, dias: datos.dias, xp_grados: datos.xp_grados };
            // Lo rechazado se conserva en la cola para no perderlo.
            claves.filter((k) => k in datos.completados).forEach((k) => delete e.cola.completados[k]);
            diasEnviados.forEach((d) => delete e.cola.dias[d]);
            escribir(e);

            const sinEnviar = Object.keys(e.cola.completados).some((k) => !datos.rechazados.includes(k));
            return sinEnviar ? 'repetir' : 'sincronizado';
        } catch {
            return 'sin-conexion';
        } finally {
            clearTimeout(reloj);
        }
    }

    /** Registros guardados en el dispositivo que PHP aún no confirma. */
    function pendientes() {
        const { cola } = leer();
        return Object.keys(cola.completados).length + Object.keys(cola.dias).length;
    }

    /** Una sola petición a la vez; repite si entraron aciertos durante el envío. */
    function sincronizar() {
        if (enCurso) return enCurso;
        if (pendientes() > 0 && estadoSync !== 'sin-conexion') {
            estadoSync = 'pendiente';
            avisar();
        }
        enCurso = (async () => {
            let resultado = await enviar();
            for (let i = 0; resultado === 'repetir' && i < 3; i++) resultado = await enviar();
            estadoSync = resultado === 'repetir' ? 'pendiente' : resultado;
            enCurso = null;
            avisar();
            return estadoSync;
        })();
        return enCurso;
    }

    window.addEventListener('online', sincronizar);
    window.addEventListener('offline', () => { estadoSync = 'sin-conexion'; avisar(); });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') sincronizar();
    });
    window.addEventListener('storage', (ev) => { if (llaves.has(ev.key)) avisar(); });
    // El servidor puede volver sin que el navegador lance "online".
    setInterval(() => {
        if (document.visibilityState === 'visible' && ['sin-conexion', 'error'].includes(estadoSync)) {
            sincronizar();
        }
    }, 30000);
    // Safari puede restaurar la página desde memoria al pulsar "atrás".
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) { avisar(); sincronizar(); } });

    return {
        grado, completados, estadoIsla, xp, racha, completar, fallar, sincronizar, pendientes,
        estadoSync: () => estadoSync,
        alCambiar: (fn) => oyentes.add(fn),
    };
}

export const TEXTO_SYNC = {
    'sincronizado': '● ONLINE · Sincronizado',
    'pendiente': '⟳ Sincronizando…',
    'sin-conexion': '⚡ OFFLINE · Progreso guardado localmente',
    'sesion': '⚡ Progreso guardado localmente · Inicia sesión',
    'error': '⚡ Progreso guardado localmente · Sin sincronizar',
};
