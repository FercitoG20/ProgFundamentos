// Núcleo cristalino 3D de la pantalla de retos: reacciona a lo que hace el jugador.
// Pensado para gastar poca GPU: poca geometría, sin sombras y como máximo ~40 cuadros por segundo.

const PALETAS = {
    dark: {
        cristal: 0x06b6d4, red: 0x38bdf8, acierto: 0x22d3ee, exito: 0x34d399,
        aviso: 0xfbbf24, error: 0xfb4d6d, aditiva: true,
    },
    light: {
        cristal: 0x2563eb, red: 0x0e7490, acierto: 0x0891b2, exito: 0x059669,
        aviso: 0xd97706, error: 0xe11d48, aditiva: false,
    },
};
const DURACION = { acierto: 1.3, fallo: 1.2 };

/** Si no hay WebGL, el juego sigue igual y queda el halo dibujado con CSS. */
const NULO = Object.freeze({
    acierto() {}, fallo() {}, victoria() {}, colapso() {}, reiniciar() {}, progreso() {}, integridad() {}, voz() {},
});

export function crearNucleo(lienzo, visor) {
    try {
        return montar(lienzo, visor);
    } catch (error) {
        console.warn('Núcleo 3D no disponible:', error);
        visor.classList.add('sin-3d');
        // El halo CSS sigue reflejando aciertos y fallos.
        const estado = (valor) => () => { visor.dataset.estado = valor; };
        return {
            ...NULO,
            acierto: estado('acierto'), fallo: estado('fallo'),
            victoria: estado('victoria'), colapso: estado('colapso'), reiniciar: estado('estable'),
        };
    }
}

function montar(lienzo, visor) {
    const T = window.THREE;
    if (!T) throw new Error('Three.js no está disponible');

    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'low-power' });
    render.setPixelRatio(Math.min(devicePixelRatio, 1.5));

    const escena = new T.Scene();
    const camara = new T.PerspectiveCamera(40, 1, 0.1, 60);
    const luz = new T.DirectionalLight(0xffffff, 0.75);
    luz.position.set(3, 4, 5);
    escena.add(new T.AmbientLight(0xffffff, 0.42), luz);

    const nucleo = new T.Group();
    escena.add(nucleo);

    // Cristal central y su corazón de luz
    const matCristal = new T.MeshPhongMaterial({ flatShading: true, shininess: 110, transparent: true, opacity: 0.82 });
    const cristal = new T.Mesh(new T.IcosahedronGeometry(1.12, 0), matCristal);
    const matAristas = new T.LineBasicMaterial({ transparent: true, opacity: 0.9 });
    cristal.add(new T.LineSegments(new T.EdgesGeometry(cristal.geometry), matAristas));
    const matCorazon = new T.MeshBasicMaterial({ transparent: true, opacity: 0.55 });
    const corazon = new T.Mesh(new T.OctahedronGeometry(0.5, 0), matCorazon);
    nucleo.add(cristal, corazon);

    // Red neuronal: malla exterior, nodos en sus vértices y algunas sinapsis internas
    const red = new T.Group();
    const geoMalla = new T.IcosahedronGeometry(2.05, 1);
    const matMalla = new T.LineBasicMaterial({ transparent: true });
    red.add(new T.LineSegments(new T.EdgesGeometry(geoMalla), matMalla));

    const unicos = new Map();
    const posiciones = geoMalla.getAttribute('position');
    for (let i = 0; i < posiciones.count; i++) {
        const v = new T.Vector3().fromBufferAttribute(posiciones, i);
        unicos.set(v.toArray().map((n) => n.toFixed(2)).join(), v);
    }
    const vertices = [...unicos.values()];
    const matNodos = new T.PointsMaterial({ size: 0.13, transparent: true });
    red.add(new T.Points(new T.BufferGeometry().setFromPoints(vertices), matNodos));

    const matSinapsis = new T.LineBasicMaterial({ transparent: true });
    const sinapsis = vertices.filter((_, i) => i % 3 === 0)
        .flatMap((v) => [v, v.clone().normalize().multiplyScalar(1.12)]);
    red.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(sinapsis), matSinapsis));
    nucleo.add(red);

    const matAnillo = new T.MeshBasicMaterial({ transparent: true });
    const geoAnillo = new T.TorusGeometry(2.55, 0.014, 6, 90);
    const anillos = [[1.25, 0.2], [1.75, -0.65]].map(([x, y]) => {
        const anillo = new T.Mesh(geoAnillo, matAnillo);
        anillo.rotation.set(x, y, 0);
        const satelite = new T.Mesh(new T.OctahedronGeometry(0.11, 0), matAnillo);
        satelite.position.x = 2.55;
        anillo.add(satelite);
        nucleo.add(anillo);
        return anillo;
    });

    const polvo = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
        // Three r128 no trae randomDirection().
        const v = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
            .normalize().multiplyScalar(2.6 + Math.random() * 2.2);
        polvo.set([v.x * 1.5, v.y * 0.8, v.z * 0.6], i * 3);
    }
    const geoPolvo = new T.BufferGeometry();
    geoPolvo.setAttribute('position', new T.BufferAttribute(polvo, 3));
    const matPolvo = new T.PointsMaterial({ size: 0.055, transparent: true, depthWrite: false });
    const particulas = new T.Points(geoPolvo, matPolvo);
    escena.add(particulas);

    // Onda expansiva de cada reacción
    const matOnda = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
    const onda = new T.Mesh(new T.RingGeometry(1.5, 1.58, 64), matOnda);
    onda.visible = false;
    escena.add(onda);

    /* ---------- Estado ---------- */

    let paleta;
    const base = new T.Color();
    const color = new T.Color();
    const temporal = new T.Color();
    let efecto = null;        // { tipo, inicio }
    let modo = 'estable';     // 'estable' | 'victoria' | 'colapso'
    let avance = 0;
    let vigor = 1;            // integridad restante, 0..1
    let velocidad = 0.3;
    let giro = 0;
    let hablando = false;

    function pintarTema() {
        paleta = PALETAS[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
        const mezcla = paleta.aditiva ? T.AdditiveBlending : T.NormalBlending;
        [matMalla, matSinapsis, matNodos, matAnillo, matPolvo, matCorazon, matOnda].forEach((m) => {
            m.blending = mezcla;
            m.needsUpdate = true;
        });
        matMalla.opacity = paleta.aditiva ? 0.42 : 0.55;
        matSinapsis.opacity = paleta.aditiva ? 0.3 : 0.4;
        matAnillo.opacity = paleta.aditiva ? 0.6 : 0.75;
        matPolvo.opacity = paleta.aditiva ? 0.7 : 0.55;
    }

    const reaccionar = (tipo) => {
        efecto = { tipo, inicio: performance.now() };
        // Victoria y colapso son definitivos: se anuncian desde el primer instante.
        visor.dataset.estado = modo === 'estable' ? tipo : modo;
    };

    /* ---------- Animación ---------- */

    let anterior = performance.now();
    const nacimiento = anterior;

    function dibujar(ahora) {
        const dt = Math.min(0.1, (ahora - anterior) / 1000);
        anterior = ahora;
        const t = ahora / 1000;

        // La rotación se acelera conforme avanza la lección.
        const meta = quieto ? 0 : modo === 'colapso' ? 0.07 : modo === 'victoria' ? 2.4 : 0.28 + avance * 1.5;
        velocidad += (meta - velocidad) * Math.min(1, dt * 3);
        giro += velocidad * dt;

        // Color en reposo: con poca integridad se inclina al ámbar.
        base.setHex(paleta.cristal);
        if (vigor <= 0.4) base.lerp(temporal.setHex(paleta.aviso), 0.65);
        if (avance >= 1) base.setHex(paleta.exito);
        if (modo === 'victoria') base.setHex(paleta.exito);
        if (modo === 'colapso') base.setHex(paleta.error);
        color.copy(base);

        let escala = 1;
        let sacudida = 0;
        let brillo = 0.22;
        let k = 0;               // 1 al empezar la reacción, 0 al terminar
        if (efecto) {
            const p = (ahora - efecto.inicio) / 1000 / DURACION[efecto.tipo];
            if (p >= 1) {
                efecto = null;
                visor.dataset.estado = modo;
            } else {
                k = 1 - p;
                if (efecto.tipo === 'acierto') {
                    // cian -> esmeralda, con dos latidos
                    temporal.setHex(paleta.acierto).lerp(new T.Color(paleta.exito), Math.min(1, p * 1.8));
                    escala += Math.abs(Math.sin(p * Math.PI * 2)) * 0.2 * k;
                } else {
                    // ámbar -> rojo, con vibración
                    temporal.setHex(paleta.aviso).lerp(new T.Color(paleta.error), Math.min(1, p * 2));
                    sacudida = quieto ? 0 : Math.sin(ahora * 0.07) * 0.28 * k * k;
                    escala -= 0.1 * Math.sin(p * Math.PI);
                }
                color.lerp(temporal, Math.min(1, k * 1.6));
                brillo += 0.55 * k;
            }
        }
        if (modo === 'victoria') { escala += quieto ? 0 : Math.sin(t * 5) * 0.06; brillo = 0.55; }

        // Mientras el narrador habla, el núcleo late con la voz.
        if (hablando && !quieto) {
            escala += Math.abs(Math.sin(t * 7) * Math.sin(t * 2.3)) * 0.09;
            brillo += 0.18;
        }

        onda.visible = k > 0 && !quieto;
        if (onda.visible) {
            onda.scale.setScalar(0.7 + (1 - k) * 1.5);
            matOnda.opacity = k * 0.75;
            matOnda.color.copy(color);
        }

        matCristal.color.copy(color);
        matCristal.emissive.copy(color).multiplyScalar(brillo);
        [matAristas, matCorazon, matNodos, matAnillo].forEach((m) => m.color.copy(color));
        if (paleta.aditiva) matAristas.color.lerp(temporal.setHex(0xffffff), 0.45);
        const colorRed = temporal.setHex(paleta.red).lerp(color, efecto || modo !== 'estable' ? 0.85 : 0.2);
        [matMalla, matSinapsis, matPolvo].forEach((m) => m.color.copy(colorRed));

        // Aparición: continúa el acercamiento iniciado en el mapa.
        const entrada = quieto ? 1 : Math.min(1, (ahora - nacimiento) / 800);
        escala *= 0.45 + 0.55 * (1 - (1 - entrada) ** 3);

        nucleo.scale.setScalar(escala);
        nucleo.position.set(sacudida, quieto ? 0 : Math.sin(t * 1.3) * 0.08, 0);
        cristal.rotation.set(giro * 0.5, giro, 0);
        corazon.rotation.set(-giro * 1.4, 0, giro);
        corazon.scale.setScalar(1 + (quieto ? 0 : Math.sin(t * (2 + avance * 4)) * 0.16));
        red.rotation.set(giro * 0.12, -giro * 0.35, 0);
        anillos[0].rotation.z = giro * 0.7;
        anillos[1].rotation.z = -giro * 0.5;
        particulas.rotation.y = giro * 0.08;

        render.render(escena, camara);
    }

    function ajustar() {
        const w = visor.clientWidth;
        const h = visor.clientHeight;
        if (!w || !h) return;
        render.setSize(w, h, false);
        camara.aspect = w / h;
        // Que el núcleo quepa completo tanto en franjas anchas como en columnas altas.
        const medio = Math.tan((camara.fov * Math.PI) / 360);
        camara.position.z = 2.85 / medio / Math.min(1, camara.aspect * 0.95);
        camara.updateProjectionMatrix();
        dibujar(performance.now());
    }

    let perdido = false;
    lienzo.addEventListener('webglcontextlost', (ev) => {
        ev.preventDefault();
        perdido = true;
        visor.classList.add('sin-3d');
    });
    lienzo.addEventListener('webglcontextrestored', () => {
        perdido = false;
        visor.classList.remove('sin-3d');
    });

    function animar(ahora) {
        requestAnimationFrame(animar);
        if (perdido || ahora - anterior < 24) return;
        dibujar(ahora);
    }

    pintarTema();
    visor.dataset.estado = modo;
    window.addEventListener('pf:tema', pintarTema);
    new ResizeObserver(ajustar).observe(visor);
    requestAnimationFrame(animar);

    return {
        acierto: () => reaccionar('acierto'),
        fallo: () => reaccionar('fallo'),
        victoria() { modo = 'victoria'; reaccionar('acierto'); },
        colapso() { modo = 'colapso'; reaccionar('fallo'); },
        reiniciar() { modo = 'estable'; efecto = null; vigor = 1; avance = 0; visor.dataset.estado = modo; },
        progreso(fraccion) { avance = Math.max(0, Math.min(1, fraccion)); },
        integridad(fraccion) { vigor = fraccion; },
        voz(activa) { hablando = activa; },
    };
}
