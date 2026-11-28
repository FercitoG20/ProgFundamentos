// Escenario 3D del mapa: las islas forman una ruta en serpentina que se acomoda a la
// forma del escenario (ancho en escritorio, vertical en teléfono) sin perder el orden.

const FOV = 28;     // lente estrecha: poca deformación entre filas cercanas y lejanas
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const TEMAS = {
    dark: {
        base: 0x101a36, rejilla: 0x6366f1, opacidadRejilla: 0.16, bloqueado: 0x8ea8e6, nodoVacio: 0x5a70a8,
        hecho: 0x34d399, pendiente: 0x46639c, particulas: 0x67e8f9, opacidadParticulas: 0.7,
        ambiente: 0.5, hemisferio: 0.42, luzTope: 0.68, contraluz: 0.5,
    },
    light: {
        base: 0xffffff, rejilla: 0x475569, opacidadRejilla: 0.16, bloqueado: 0x8fa0b8, nodoVacio: 0xcbd5e1,
        hecho: 0x059669, pendiente: 0xa9b8cc, particulas: 0x2563eb, opacidadParticulas: 0.22,
        ambiente: 0.72, hemisferio: 0.18, luzTope: 0.42, contraluz: 0,
    },
};

function crearCentro(T, tipo, material) {
    const grupo = new T.Group();
    const pieza = (geometria, x = 0, y = 0, z = 0, mat = material) => {
        const malla = new T.Mesh(geometria, mat);
        malla.position.set(x, y, z);
        grupo.add(malla);
        return malla;
    };

    switch (tipo) {
        case 'torre': pieza(new T.CylinderGeometry(0.5, 1.5, 5, 8), 0, 2.5); break;
        case 'cristal': pieza(new T.IcosahedronGeometry(2, 0), 0, 2.3); break;
        case 'compuerta':
            pieza(new T.BoxGeometry(0.5, 3.4, 0.5), -1.3, 1.7);
            pieza(new T.BoxGeometry(0.5, 3.4, 0.5), 1.3, 1.7);
            pieza(new T.BoxGeometry(3.6, 0.5, 0.5), 0, 3.4);
            pieza(new T.OctahedronGeometry(0.7, 0), 0, 1.8); break;
        case 'bucle': pieza(new T.TorusKnotGeometry(1.2, 0.32, 80, 12), 0, 2.4); break;
        case 'red':
            pieza(new T.SphereGeometry(1.2, 16, 16), 0, 2.3);
            pieza(new T.IcosahedronGeometry(2, 1), 0, 2.3, 0, material.clone()).material.wireframe = true; break;
        case 'contenedor':
            for (let i = 0; i < 4; i++) pieza(new T.BoxGeometry(2.2, 0.7, 1.2), 0, i * 0.95 + 0.7); break;
        case 'engranes':
            pieza(new T.TorusGeometry(1.4, 0.34, 12, 28), -0.4, 2.2).rotation.z = Math.PI / 6;
            pieza(new T.TorusGeometry(0.85, 0.26, 12, 24), 1.5, 1.1).rotation.z = -Math.PI / 3; break;
        case 'proyector':
            pieza(new T.CylinderGeometry(1.5, 2, 0.8, 8), 0, 0.7);
            pieza(new T.OctahedronGeometry(1.3, 0), 0, 2.8); break;
        case 'nodo':
            pieza(new T.SphereGeometry(1.2, 16, 16), 0, 2.2);
            for (let i = 0; i < 5; i++) {
                const a = (i / 5) * Math.PI * 2;
                pieza(new T.SphereGeometry(0.34, 10, 10), Math.sin(a) * 2.1, 2.2, Math.cos(a) * 2.1);
            } break;
        default:
            pieza(new T.BoxGeometry(2.8, 1.8, 1.8), 0, 1.2);
            pieza(new T.SphereGeometry(0.8, 16, 16), 0, 3);
    }
    return grupo;
}

/** Degradado radial para el resplandor de las plataformas. */
function crearResplandor(T) {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 128;
    const ctx = lienzo.getContext('2d');
    const degradado = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    degradado.addColorStop(0, 'rgba(255,255,255,0.9)');
    degradado.addColorStop(0.45, 'rgba(255,255,255,0.42)');
    degradado.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = degradado;
    ctx.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(lienzo);
}

export function crearMapa3D({ escenario, lienzo, capa, catalogo, estadoIsla, alElegir, alResaltar, el }) {
    const T = window.THREE;
    if (!T) throw new Error('Three.js no está disponible');

    const tactil = matchMedia('(pointer: coarse)').matches;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Lanza una excepción si el dispositivo no ofrece WebGL.
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
    render.setPixelRatio(Math.min(devicePixelRatio, tactil ? 1.75 : 2));

    const escena = new T.Scene();
    const camara = new T.PerspectiveCamera(FOV, 1, 0.5, 1500);
    const controles = new T.OrbitControls(camara, lienzo);
    Object.assign(controles, {
        enableDamping: true, dampingFactor: 0.1, rotateSpeed: 0.45, enablePan: false,
        minPolarAngle: Math.PI / 10, maxPolarAngle: Math.PI / 2.6,
        minAzimuthAngle: -0.55, maxAzimuthAngle: 0.55,
    });

    const ambiente = new T.AmbientLight(0xffffff, 0.6);
    const hemisferio = new T.HemisphereLight(0x60a5fa, 0x0b1224, 0.4);
    const luz = new T.DirectionalLight(0xffffff, 0.65);
    luz.position.set(18, 34, 22);
    // Luz trasera cian: separa las siluetas del fondo en modo oscuro.
    const contraluz = new T.DirectionalLight(0x38bdf8, 0);
    contraluz.position.set(-24, 16, -28);
    escena.add(ambiente, hemisferio, luz, contraluz);

    const rejilla = new T.GridHelper(360, 72, 0xffffff, 0xffffff);
    rejilla.material.transparent = true;
    rejilla.material.depthWrite = false;
    rejilla.position.y = -3;
    escena.add(rejilla);

    const puntos = new Float32Array(420 * 3).map((_, i) =>
        (Math.random() - 0.5) * (i % 3 === 1 ? 34 : 190) + (i % 3 === 1 ? 6 : 0));
    const geoParticulas = new T.BufferGeometry();
    geoParticulas.setAttribute('position', new T.BufferAttribute(puntos, 3));
    const particulas = new T.Points(geoParticulas,
        new T.PointsMaterial({ size: 0.34, transparent: true, depthWrite: false }));
    escena.add(particulas);

    const geoBase = new T.CylinderGeometry(4, 4.4, 0.8, 6);
    const geoBorde = new T.EdgesGeometry(geoBase);
    const geoNodo = new T.CylinderGeometry(0.42, 0.42, 0.3, 6);
    const geoAro = new T.TorusGeometry(5.3, 0.11, 8, 64);
    // Solo en modo oscuro: filo luminoso hexagonal y resplandor bajo cada plataforma.
    const geoFilo = new T.TorusGeometry(4.04, 0.15, 6, 6);
    const geoZocalo = new T.TorusGeometry(4.44, 0.07, 6, 6);
    const geoHalo = new T.PlaneGeometry(16, 16);
    const texturaHalo = crearResplandor(T);

    const islas = catalogo.map((isla) => {
        const grupo = new T.Group();

        const material = new T.MeshPhongMaterial({ shininess: 90, transparent: true, opacity: 0.94, flatShading: true });
        const centro = crearCentro(T, isla.centro, material);
        centro.scale.setScalar(0.92);
        const base = new T.Mesh(geoBase, new T.MeshPhongMaterial({ flatShading: true, transparent: true, opacity: 0.92 }));
        base.position.y = -0.4;
        const borde = new T.LineSegments(geoBorde, new T.LineBasicMaterial({ transparent: true }));
        borde.position.copy(base.position);
        const aro = new T.Mesh(geoAro, new T.MeshBasicMaterial({ transparent: true }));
        aro.rotation.x = Math.PI / 2;
        aro.visible = false;
        const matFilo = new T.MeshBasicMaterial({ transparent: true });
        const filo = new T.Group();
        [[geoFilo, 0.02], [geoZocalo, -0.78]].forEach(([geometria, y]) => {
            const linea = new T.Mesh(geometria, matFilo);
            // Acostado y girado 30° para coincidir con las esquinas del prisma.
            linea.rotation.set(Math.PI / 2, 0, Math.PI / 6);
            linea.position.y = y;
            filo.add(linea);
        });
        const halo = new T.Mesh(geoHalo, new T.MeshBasicMaterial({
            map: texturaHalo, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        }));
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = -1.1;
        grupo.add(centro, base, borde, aro, filo, halo);

        const total = isla.retos.length || 5;
        const nodos = Array.from({ length: total }, (_, j) => {
            // Arco frontal de la plataforma: se llena de izquierda a derecha.
            const a = Math.PI * (0.85 - (total > 1 ? j / (total - 1) : 0.5) * 0.7);
            const nodo = new T.Mesh(geoNodo, new T.MeshBasicMaterial());
            nodo.position.set(Math.cos(a) * 2.9, 0.15, Math.sin(a) * 2.9);
            grupo.add(nodo);
            return nodo;
        });

        const numero = el('b', {}, String(isla.id));
        const etiqueta = el('button', {
            type: 'button', class: 'etiqueta-isla', tabindex: '-1', style: `--color:${isla.color}`,
            onclick: () => alElegir(isla),
            onpointerenter: () => alResaltar(isla.id),
            onpointerleave: () => alResaltar(null),
        }, numero,
            // "rotulo": nombre corto para el escenario cuando el título no cabe sin encimarse.
            el('span', { class: 'largo' }, isla.rotulo || isla.titulo),
            el('span', { class: 'breve' }, isla.corto));
        capa.append(etiqueta);

        grupo.traverse((o) => { o.userData.idIsla = isla.id; });
        halo.userData.idIsla = null;     // el resplandor no es tocable
        escena.add(grupo);
        return { isla, grupo, centro, material, base, borde, aro, filo, matFilo, halo, nodos, etiqueta };
    });

    /* ---------- Ruta entre islas ---------- */

    let tramos = [];
    const pulso = new T.Mesh(new T.SphereGeometry(0.6, 12, 12), new T.MeshBasicMaterial());
    escena.add(pulso);

    function trazarRuta(separacion) {
        tramos.forEach((t) => { escena.remove(t.malla); t.malla.geometry.dispose(); t.malla.material.dispose(); });
        tramos = islas.slice(1).map((destino, i) => {
            const a = islas[i].grupo.position;
            const b = destino.grupo.position;
            const medio = a.clone().add(b).multiplyScalar(0.5);
            // Al cambiar de fila, el camino rodea por fuera.
            if (Math.abs(a.x - b.x) < 0.1) medio.x += Math.sign(a.x || 1) * separacion * 0.5;
            const curva = new T.QuadraticBezierCurve3(
                a.clone().setY(-0.5), medio.setY(-0.5), b.clone().setY(-0.5));
            const malla = new T.Mesh(new T.TubeGeometry(curva, 24, 0.2, 6),
                new T.MeshBasicMaterial({ transparent: true }));
            escena.add(malla);
            return { curva, malla };
        });
    }

    /* ---------- Distribución y encuadre ---------- */

    let ancho = 0;
    let alto = 0;
    let general = null;       // { posicion, objetivo }
    let vuelo = null;
    let elevacion = 0.9;

    function distribuir() {
        const aspecto = ancho / alto;
        const columnas = ancho < 600 ? (aspecto > 1.45 ? 4 : 3) : (aspecto >= 1.1 ? 5 : 4);
        const filas = Math.ceil(islas.length / columnas);
        elevacion = aspecto < 1.3 ? 1.02 : 0.88;
        // Se estira la separación en el eje que sobre, para aprovechar la forma del escenario.
        const inclinacion = (filas - 1) * Math.sin(elevacion);
        const sz = limitar((((columnas - 1) * 13.5 + 11) / aspecto - 9) / inclinacion, 13, 22);
        const sx = limitar(((inclinacion * sz + 9) * aspecto - 11) / (columnas - 1), 13.5, 22);

        islas.forEach(({ grupo }, i) => {
            const fila = Math.floor(i / columnas);
            const paso = i % columnas;
            const columna = fila % 2 ? columnas - 1 - paso : paso;
            grupo.position.set((columna - (columnas - 1) / 2) * sx, 0, (fila - (filas - 1) / 2) * sz);
        });
        trazarRuta(sx);
    }

    /** Acerca la cámara lo máximo posible sin recortar islas ni etiquetas. */
    function encuadrar() {
        const direccion = new T.Vector3(0, Math.sin(elevacion), Math.cos(elevacion));
        const objetivo = new T.Vector3();
        const margenX = Math.min(0.2, (ancho < 600 ? 22 : 46) / (ancho / 2));
        // Márgenes que dejan libres las capas de la interfaz: botones arriba y marcadores abajo.
        // En teléfono horizontal los marcadores suben junto a los botones (ver mapa1.css).
        const bajo = matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
        const arriba = Math.min(0.4, 58 / (alto / 2));
        const abajo = Math.min(0.4, (bajo ? 34 : 56) / (alto / 2));
        const extremos = islas.flatMap(({ grupo }) => [[-4.6, 0, 0], [4.6, 0, 0], [0, 5, 0], [0, -0.8, 5], [0, 0, -4.2]]
            .map(([x, y, z]) => new T.Vector3(x, y, z).add(grupo.position)));
        const v = new T.Vector3();

        function proyectar(distancia) {
            camara.position.copy(direccion).multiplyScalar(distancia).add(objetivo);
            camara.lookAt(objetivo);
            camara.updateMatrixWorld();
            const caja = { x: 0, min: Infinity, max: -Infinity };
            extremos.forEach((p) => {
                v.copy(p).project(camara);
                caja.x = Math.max(caja.x, Math.abs(v.x));
                caja.min = Math.min(caja.min, v.y);
                caja.max = Math.max(caja.max, v.y);
            });
            return caja;
        }

        let distancia = 100;
        for (let vuelta = 0; vuelta < 5; vuelta++) {
            let cerca = 12;
            let lejos = 700;
            for (let i = 0; i < 28; i++) {
                const d = (cerca + lejos) / 2;
                const c = proyectar(d);
                if (c.x <= 1 - margenX && c.max - c.min <= 2 - arriba - abajo) lejos = d;
                else cerca = d;
            }
            distancia = lejos;
            const c = proyectar(distancia);
            const desfase = (c.min + c.max) / 2 - (abajo - arriba) / 2;
            objetivo.z -= desfase * distancia * Math.tan((FOV * Math.PI) / 360) / Math.sin(elevacion);
        }
        general = { objetivo, posicion: direccion.clone().multiplyScalar(distancia).add(objetivo) };
        controles.minDistance = distancia * 0.45;
        controles.maxDistance = distancia * 1.5;
    }

    function volar(posicion, objetivo, duracion) {
        if (quieto || !duracion) {
            vuelo = null;
            camara.position.copy(posicion);
            controles.target.copy(objetivo);
            controles.enabled = true;
            controles.update();
            return;
        }
        controles.enabled = false;
        vuelo = {
            desde: camara.position.clone(), objetivoDesde: controles.target.clone(),
            posicion: posicion.clone(), objetivo: objetivo.clone(), inicio: performance.now(), duracion,
        };
    }

    const vistaGeneral = (duracion = 600) => general && volar(general.posicion, general.objetivo, duracion);

    function ajustar() {
        const { clientWidth: w, clientHeight: h } = escenario;
        if (!w || !h || (w === ancho && h === alto)) return;
        ancho = w;
        alto = h;
        render.setSize(w, h, false);
        camara.aspect = w / h;
        camara.updateProjectionMatrix();
        distribuir();
        encuadrar();
        vistaGeneral(0);
        pintar();
        dibujar(performance.now());
    }

    /* ---------- Estado y tema ---------- */

    const blanco = new T.Color(0xffffff);
    let activa = 1;
    let resaltada = null;
    let negada = null;

    function pintar() {
        const claro = document.documentElement.dataset.theme === 'light';
        const tema = TEMAS[claro ? 'light' : 'dark'];
        ambiente.intensity = tema.ambiente;
        hemisferio.intensity = tema.hemisferio;
        luz.intensity = tema.luzTope;
        contraluz.intensity = tema.contraluz;
        rejilla.material.color.setHex(tema.rejilla);
        rejilla.material.opacity = tema.opacidadRejilla;
        particulas.material.color.setHex(tema.particulas);
        particulas.material.opacity = tema.opacidadParticulas;

        const estados = islas.map(({ isla }) => estadoIsla(isla.id));
        const enCurso = estados.findIndex((e) => e.estado === 'activa');
        activa = enCurso >= 0 ? enCurso + 1
            : Math.max(1, estados.reduce((n, e, i) => (e.desbloqueada ? i + 1 : n), 1));

        islas.forEach((item, i) => {
            const e = estados[i];
            const color = new T.Color(item.isla.color);
            if (claro) {
                const hsl = color.getHSL({});
                color.setHSL(hsl.h, hsl.s, Math.min(hsl.l, 0.4));
            }
            const visible = e.desbloqueada ? color : new T.Color(tema.bloqueado);
            item.centro.traverse((m) => {
                if (!m.isMesh) return;
                m.material.color.copy(visible);
                m.material.emissive.copy(visible).multiplyScalar(e.desbloqueada ? (claro ? 0.12 : 0.34) : 0.06);
            });
            item.base.material.color.setHex(tema.base);
            // En oscuro la plataforma se tiñe del color de su isla.
            if (!claro) item.base.material.color.lerp(visible, e.desbloqueada ? 0.2 : 0.08);
            item.base.material.emissive.copy(visible).multiplyScalar(claro ? 0 : e.desbloqueada ? 0.09 : 0.03);
            item.borde.material.color.copy(visible);
            item.borde.material.opacity = e.desbloqueada ? 1 : 0.7;
            item.filo.visible = !claro;
            item.matFilo.color.copy(visible).lerp(blanco, e.desbloqueada ? 0.18 : 0.08);
            item.matFilo.opacity = e.desbloqueada ? 1 : 0.92;
            item.halo.visible = !claro;
            item.halo.material.color.copy(visible);
            item.halo.material.opacity = e.desbloqueada ? (item.isla.id === activa ? 0.75 : 0.5) : 0.2;
            item.aro.material.color.copy(color);
            item.aro.visible = item.isla.id === activa;
            item.nodos.forEach((n, j) => n.material.color.set(
                j < e.hechos ? tema.hecho : tema.nodoVacio));
            item.etiqueta.className = `etiqueta-isla ${e.estado}${item.isla.id === activa ? ' actual' : ''}${item.isla.id === resaltada ? ' resaltada' : ''}`;
        });

        tramos.forEach((t, i) => {
            const recorrido = estados[i].estado === 'completada';
            t.malla.material.color.setHex(recorrido ? tema.hecho : tema.pendiente);
            t.malla.material.opacity = recorrido ? 0.95 : 0.8;
        });
        pulso.material.color.setHex(claro ? 0x2563eb : 0x67e8f9);
    }

    /* ---------- Interacción ---------- */

    const rayo = new T.Raycaster();
    const cursor = new T.Vector2();
    function islaEn(ev) {
        const r = lienzo.getBoundingClientRect();
        cursor.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        rayo.setFromCamera(cursor, camara);
        const golpe = rayo.intersectObjects(islas.map((i) => i.grupo), true)
            .find((g) => g.object.userData.idIsla);
        return golpe ? catalogo.find((i) => i.id === golpe.object.userData.idIsla) : null;
    }
    // Distingue un toque de un arrastre para girar la cámara.
    let inicio = null;
    lienzo.addEventListener('pointerdown', (ev) => { inicio = [ev.clientX, ev.clientY]; });
    lienzo.addEventListener('pointerup', (ev) => {
        if (!inicio || Math.hypot(ev.clientX - inicio[0], ev.clientY - inicio[1]) > 6) return;
        const isla = islaEn(ev);
        if (isla) alElegir(isla);
    });
    lienzo.addEventListener('pointermove', (ev) => {
        if (ev.pointerType !== 'mouse' || ev.buttons) return;
        const isla = islaEn(ev);
        lienzo.style.cursor = isla ? 'pointer' : 'grab';
        alResaltar(isla?.id ?? null);
    });

    /* ---------- Animación ---------- */

    const punto = new T.Vector3();
    let anterior = 0;
    function dibujar(ahora) {
        const t = quieto ? 0 : ahora / 1000;
        if (vuelo) {
            const k = limitar((ahora - vuelo.inicio) / vuelo.duracion, 0, 1);
            const s = suavizar(k);
            camara.position.lerpVectors(vuelo.desde, vuelo.posicion, s);
            controles.target.lerpVectors(vuelo.objetivoDesde, vuelo.objetivo, s);
            camara.lookAt(controles.target);
            if (k === 1) { vuelo = null; controles.enabled = true; }
        } else {
            controles.update();
        }

        islas.forEach((item, i) => {
            const meta = item.isla.id === resaltada ? 1.14 : 1;
            item.grupo.scale.setScalar(item.grupo.scale.x + (meta - item.grupo.scale.x) * (quieto ? 1 : 0.18));
            item.centro.rotation.y = t * 0.35 + i;
            item.centro.position.y = 0.2 + Math.sin(t * 1.1 + i) * 0.18;
            item.aro.scale.setScalar(1 + Math.sin(t * 3) * 0.045);
            item.aro.material.opacity = 0.65 + Math.sin(t * 3) * 0.3;
        });
        if (negada) {
            const k = (ahora - negada.inicio) / 420;
            const item = islas[negada.id - 1];
            item.centro.position.x = k < 1 && !quieto ? Math.sin(k * 38) * 0.6 * (1 - k) : 0;
            if (k >= 1) negada = null;
        }

        // El pulso recorre la ruta en orden hasta la isla actual.
        const hasta = limitar(activa - 1, 1, tramos.length);
        pulso.visible = !quieto && tramos.length > 0;
        if (pulso.visible) {
            const avance = (t * 0.8) % hasta;
            const n = Math.floor(avance);
            pulso.position.copy(tramos[n].curva.getPoint(avance - n));
        }
        particulas.rotation.y = t * 0.012;

        render.render(escena, camara);

        islas.forEach(({ grupo, etiqueta }) => {
            punto.set(0, -0.8, 4.4).multiply(grupo.scale).add(grupo.position).project(camara);
            const x = Math.round((punto.x + 1) * ancho / 2);
            const y = Math.round((1 - punto.y) * alto / 2);
            // Posiciones enteras: el texto se mantiene nítido.
            etiqueta.style.transform = `translate(${x - Math.round(etiqueta.offsetWidth / 2)}px, ${y - 6}px)`;
        });
    }

    function animar(ahora) {
        requestAnimationFrame(animar);
        if (!ancho || (tactil && !vuelo && ahora - anterior < 30)) return;
        anterior = ahora;
        dibujar(ahora);
    }

    new ResizeObserver(ajustar).observe(escenario);
    window.addEventListener('pf:tema', pintar);
    ajustar();
    requestAnimationFrame(animar);

    return {
        actualizar: pintar,
        vistaGeneral,
        resaltar(id) {
            resaltada = id;
            islas.forEach((i) => i.etiqueta.classList.toggle('resaltada', i.isla.id === id));
        },
        negar(id) { negada = { id, inicio: performance.now() }; },
        /** Vuela hacia la isla y devuelve la duración en milisegundos. */
        enfocar(id) {
            if (quieto) return 0;
            const objetivo = islas[id - 1].grupo.position.clone().setY(2);
            const direccion = camara.position.clone().sub(controles.target).multiplyScalar(0.34);
            volar(direccion.add(objetivo), objetivo, 520);
            return 480;
        },
    };
}
