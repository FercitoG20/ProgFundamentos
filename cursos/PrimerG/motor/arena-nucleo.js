// Núcleo energético 3D que divide la Arena: cambia de color y se inclina hacia quien
// va adelante, y destella cuando alguien responde. Sin WebGL queda el halo de CSS.

const PALETAS = {
    dark: { espera: 0x6366f1, ventaja: 0x22d3ee, atras: 0xa78bfa, empate: 0xfbbf24, rival: 0xc084fc, aditiva: true },
    light: { espera: 0x2563eb, ventaja: 0x0891b2, atras: 0x7c3aed, empate: 0xd97706, rival: 0x9333ea, aditiva: false },
};
const DURACION_DESTELLO = 0.9;

/**
 * estado(nombre): 'espera' | 'ventaja' | 'atras' | 'empate'
 * destello(quien): 'yo' | 'rival'
 * apurar(bool): late más rápido en los últimos segundos.
 */
export function crearNucleoArena(lienzo, visor) {
    let estado = 'espera';
    const ponerEstado = (nombre) => { estado = nombre; visor.dataset.estado = nombre; };

    // El halo CSS refleja estado y destellos aunque no haya WebGL.
    let relojCss;
    const destelloCss = (quien) => {
        clearTimeout(relojCss);
        delete visor.dataset.destello;
        void visor.offsetWidth;                  // reinicia la animación
        visor.dataset.destello = quien;
        relojCss = setTimeout(() => delete visor.dataset.destello, DURACION_DESTELLO * 1000);
    };

    let escena3d = null;
    try {
        escena3d = montar(lienzo, visor, () => estado);
    } catch (error) {
        console.warn('Núcleo 3D no disponible:', error);
        visor.classList.add('sin-3d');
    }
    ponerEstado(estado);

    return {
        estado: ponerEstado,
        destello(quien) { destelloCss(quien); escena3d?.destello(quien); },
        apurar(activo) { visor.classList.toggle('apurado', activo); escena3d?.apurar(activo); },
        liberar() { escena3d?.liberar(); },
    };
}

function montar(lienzo, visor, leerEstado) {
    const T = window.THREE;
    if (!T) throw new Error('Three.js no está disponible');

    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'low-power' });
    render.setPixelRatio(Math.min(devicePixelRatio, 1.5));

    const escena = new T.Scene();
    const camara = new T.PerspectiveCamera(40, 1, 0.1, 60);
    const luz = new T.DirectionalLight(0xffffff, 0.75);
    luz.position.set(3, 4, 5);
    escena.add(new T.AmbientLight(0xffffff, 0.45), luz);

    const nucleo = new T.Group();
    escena.add(nucleo);

    // Cristal bipiramidal: el eje que se inclina hacia el líder
    const matCristal = new T.MeshPhongMaterial({ flatShading: true, shininess: 110, transparent: true, opacity: 0.5 });
    const cristal = new T.Mesh(new T.OctahedronGeometry(1.25, 0), matCristal);
    cristal.scale.set(0.82, 1.3, 0.82);
    const matAristas = new T.LineBasicMaterial({ transparent: true, opacity: 0.9 });
    cristal.add(new T.LineSegments(new T.EdgesGeometry(cristal.geometry), matAristas));
    const matCorazon = new T.MeshBasicMaterial({ transparent: true, opacity: 0.4, wireframe: true });
    const corazon = new T.Mesh(new T.IcosahedronGeometry(0.55, 1), matCorazon);
    nucleo.add(cristal, corazon);

    // Eje de energía que une ambos lados
    const matEje = new T.MeshBasicMaterial({ transparent: true, opacity: 0.55 });
    const eje = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 4.6, 6), matEje);
    nucleo.add(eje);

    const matAnillo = new T.MeshBasicMaterial({ transparent: true });
    const geoAnillo = new T.TorusGeometry(2.25, 0.016, 6, 90);
    const anillos = [[1.35, 0.25], [1.7, -0.7], [0.5, 1.1]].map(([x, y]) => {
        const anillo = new T.Mesh(geoAnillo, matAnillo);
        anillo.rotation.set(x, y, 0);
        const satelite = new T.Mesh(new T.OctahedronGeometry(0.1, 0), matAnillo);
        satelite.position.x = 2.25;
        anillo.add(satelite);
        nucleo.add(anillo);
        return anillo;
    });

    const polvo = new Float32Array(110 * 3);
    for (let i = 0; i < 110; i++) {
        const v = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
            .normalize().multiplyScalar(2.4 + Math.random() * 2.4);
        polvo.set([v.x, v.y * 1.2, v.z * 0.6], i * 3);
    }
    const geoPolvo = new T.BufferGeometry();
    geoPolvo.setAttribute('position', new T.BufferAttribute(polvo, 3));
    const matPolvo = new T.PointsMaterial({ size: 0.06, transparent: true, depthWrite: false });
    const particulas = new T.Points(geoPolvo, matPolvo);
    escena.add(particulas);

    const matOnda = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
    const onda = new T.Mesh(new T.RingGeometry(1.55, 1.66, 64), matOnda);
    onda.visible = false;
    escena.add(onda);

    let paleta;
    const color = new T.Color(0x6366f1);
    const meta = new T.Color();
    const blanco = new T.Color(0xffffff);
    let destello = null;                       // { quien, inicio }
    let apuro = false;
    let giro = 0;
    let inclinacion = 0;
    let vertical = false;                      // columna alta (escritorio) o franja (teléfono)
    let anterior = performance.now();
    let activo = true;
    let perdido = false;

    function pintarTema() {
        paleta = PALETAS[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
        const mezcla = paleta.aditiva ? T.AdditiveBlending : T.NormalBlending;
        [matCorazon, matEje, matAnillo, matPolvo, matOnda].forEach((m) => { m.blending = mezcla; m.needsUpdate = true; });
        matAnillo.opacity = paleta.aditiva ? 0.55 : 0.75;
        matPolvo.opacity = paleta.aditiva ? 0.65 : 0.5;
    }

    function dibujar(ahora) {
        const dt = Math.min(0.1, (ahora - anterior) / 1000);
        anterior = ahora;
        const t = ahora / 1000;
        const estado = leerEstado();
        const suave = quieto ? 1 : Math.min(1, dt * 4);

        color.lerp(meta.setHex(paleta[estado] ?? paleta.espera), suave);
        const rumbo = estado === 'ventaja' ? 1 : estado === 'atras' ? -1 : 0;
        inclinacion += (rumbo - inclinacion) * suave;
        giro += (quieto ? 0 : apuro ? 1.7 : 0.55) * dt;

        let k = 0;
        if (destello) {
            const p = (ahora - destello.inicio) / 1000 / DURACION_DESTELLO;
            if (p >= 1) destello = null;
            else k = 1 - p;
        }
        const tono = color.clone();
        if (k && destello.quien === 'rival') tono.lerp(meta.setHex(paleta.rival), k);
        if (k && destello.quien === 'yo') tono.lerp(blanco, k * 0.7);

        // Escritorio: tú a la izquierda. Teléfono: tú abajo y el rival arriba.
        if (vertical) {
            nucleo.rotation.set(0, 0, inclinacion * 0.42);
            nucleo.position.set(-inclinacion * 0.25, 0, 0);
        } else {
            // En la franja horizontal el eje se acuesta hacia abajo (tú) o arriba (rival).
            nucleo.rotation.set(0, 0, -inclinacion * 0.5);
            nucleo.position.set(0, -inclinacion * 0.18, 0);
        }
        const latido = quieto ? 0 : Math.sin(t * (apuro ? 9 : 2.2)) * (apuro ? 0.07 : 0.03);
        nucleo.scale.setScalar(1 + latido + k * 0.16);

        matCristal.color.copy(tono);
        matCristal.emissive.copy(tono).multiplyScalar(0.25 + k * 0.7);
        [matAristas, matCorazon, matEje, matAnillo, matPolvo].forEach((m) => m.color.copy(tono));
        if (paleta.aditiva) matAristas.color.lerp(blanco, 0.45);

        cristal.rotation.y = giro;
        corazon.rotation.set(-giro * 1.3, giro * 0.8, 0);
        anillos.forEach((a, i) => { a.rotation.z = giro * (i % 2 ? -0.6 : 0.75) + i; });
        particulas.rotation.y = giro * 0.12;

        onda.visible = k > 0 && !quieto;
        if (onda.visible) {
            onda.scale.setScalar(0.5 + (1 - k) * 2);
            matOnda.opacity = k * 0.85;
            matOnda.color.copy(tono);
        }
        render.render(escena, camara);
    }

    function ajustar() {
        const w = visor.clientWidth;
        const h = visor.clientHeight;
        if (!w || !h) return;
        vertical = h > w * 0.9;
        render.setSize(w, h, false);
        camara.aspect = w / h;
        const medio = Math.tan((camara.fov * Math.PI) / 360);
        camara.position.z = (vertical ? 3 : 2.45) / medio / Math.min(1, camara.aspect * 0.95);
        camara.updateProjectionMatrix();
        dibujar(performance.now());
    }

    function animar(ahora) {
        if (!activo) return;
        requestAnimationFrame(animar);
        if (perdido || ahora - anterior < 24 || !visor.clientHeight) return;
        dibujar(ahora);
    }

    lienzo.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); perdido = true; visor.classList.add('sin-3d'); });
    lienzo.addEventListener('webglcontextrestored', () => { perdido = false; visor.classList.remove('sin-3d'); });

    pintarTema();
    window.addEventListener('pf:tema', pintarTema);
    const observador = new ResizeObserver(ajustar);
    observador.observe(visor);
    requestAnimationFrame(animar);

    return {
        destello(quien) { destello = { quien, inicio: performance.now() }; },
        apurar(v) { apuro = v; },
        liberar() { activo = false; observador.disconnect(); window.removeEventListener('pf:tema', pintarTema); render.dispose(); },
    };
}
