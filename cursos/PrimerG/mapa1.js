// Mapa del Primer Grado: ruta vertical en móvil y galaxia 3D (Three.js) en escritorio.

import { crearProgreso, TEXTO_SYNC } from './motor/progreso.js';
import { registrarPWA } from './motor/pwa.js';
import { el } from './motor/dom.js';
import { sonar } from './motor/audio.js';

const $ = (id) => document.getElementById(id);
const catalogo = JSON.parse($('catalogo').textContent);
const progreso = crearProgreso({ usuarioId: Number(document.body.dataset.usuario), catalogo });
const vistaAmplia = matchMedia('(min-width: 900px) and (min-height: 560px) and (orientation: landscape)');

let galaxia = null;        // controlador de la vista 3D
let cargando3d = null;

function textoEstado(isla, e) {
    switch (e.estado) {
        case 'completada':   return 'Sincronizada ✓ · Repasar';
        case 'activa':       return e.hechos ? `${e.hechos}/${e.total} retos · Continuar` : `${e.total} retos · Iniciar`;
        case 'construccion': return 'En construcción';
        default:             return `🔒 Completa la isla ${isla.id - 1}`;
    }
}

let relojAviso;
function aviso(texto) {
    $('aviso').textContent = texto;
    $('aviso').hidden = false;
    clearTimeout(relojAviso);
    relojAviso = setTimeout(() => { $('aviso').hidden = true; }, 2800);
}

function abrir(isla) {
    const e = progreso.estadoIsla(isla.id);
    if (e.estado === 'activa' || e.estado === 'completada') {
        sonar('toque');
        location.href = `nucleo.php?isla=${isla.id}`;
        return;
    }
    sonar('quitar');
    aviso(e.estado === 'construccion'
        ? `${isla.titulo}: sus retos llegarán pronto.`
        : `Completa la isla ${isla.id - 1} para desbloquear ${isla.titulo}.`);
}

function pintarRuta() {
    $('ruta').replaceChildren(...catalogo.map((isla) => {
        const e = progreso.estadoIsla(isla.id);
        const puntos = e.total
            ? el('span', { class: 'isla-puntos', 'aria-hidden': 'true' },
                ...Array.from({ length: e.total }, (_, i) => el('i', { class: i < e.hechos ? 'hecho' : '' })))
            : null;
        return el('li', {},
            el('button', {
                type: 'button',
                class: `isla panel ${e.estado}`,
                style: `--color:${isla.color}`,
                'aria-disabled': String(e.estado === 'bloqueada' || e.estado === 'construccion'),
                onclick: () => abrir(isla),
            },
            el('span', { class: 'isla-numero' }, String(isla.id)),
            el('span', { class: 'isla-datos' },
                el('strong', {}, isla.titulo),
                el('small', {}, textoEstado(isla, e)),
                puntos)));
    }));
}

function pintar() {
    const total = catalogo.reduce((n, i) => n + (i.retos.length || 5), 0);
    const hechos = catalogo.reduce((n, i) => n + progreso.estadoIsla(i.id).hechos, 0);
    const porcentaje = Math.min(100, Math.round((hechos / total) * 100));
    $('avance-relleno').style.width = `${porcentaje}%`;
    $('avance-texto').textContent = `${porcentaje}%`;
    $('racha').textContent = `🔥 ${progreso.racha()}`;
    $('xp').textContent = `${progreso.xp()} XP`;
    $('estado-sync').textContent = TEXTO_SYNC[progreso.estadoSync()];
    pintarRuta();
    galaxia?.actualizar();
}

/* ---------------- Vista 3D ---------------- */

const cargarScript = (src) => new Promise((resolver, rechazar) => {
    document.head.append(el('script', { src, onload: resolver, onerror: rechazar }));
});

async function cargarThree() {
    for (const archivo of ['three.min.js', 'CSS2DRenderer.js', 'OrbitControls.js']) {
        await cargarScript(`../../librerias/${archivo}`);
    }
}

function crearCentro(tipo, color) {
    const T = window.THREE;
    const solido = new T.MeshPhongMaterial({ color, shininess: 100, emissive: color, emissiveIntensity: 0.45 });
    const plano = new T.MeshBasicMaterial({ color });
    const grupo = new T.Group();
    const pieza = (geometria, material = solido, x = 0, y = 0, z = 0) => {
        const malla = new T.Mesh(geometria, material);
        malla.position.set(x, y, z);
        grupo.add(malla);
        return malla;
    };

    switch (tipo) {
        case 'torre': pieza(new T.CylinderGeometry(0.5, 1.5, 5, 8), solido, 0, 2.5); break;
        case 'cristal': pieza(new T.IcosahedronGeometry(2, 0), solido, 0, 2); break;
        case 'compuerta':
            pieza(new T.BoxGeometry(0.5, 3, 0.5), solido, -1, 1.5);
            pieza(new T.BoxGeometry(0.5, 3, 0.5), solido, 1, 1.5);
            pieza(new T.BoxGeometry(3, 0.5, 0.5), plano, 0, 1.5); break;
        case 'bucle': pieza(new T.TorusKnotGeometry(1.2, 0.3, 80, 12), solido, 0, 2); break;
        case 'red':
            pieza(new T.SphereGeometry(1.5, 16, 16), solido, 0, 2);
            pieza(new T.IcosahedronGeometry(1.9, 1),
                new T.MeshBasicMaterial({ color: 0xaaaaff, wireframe: true, transparent: true, opacity: 0.3 }), 0, 2); break;
        case 'contenedor':
            for (let i = 0; i < 4; i++) pieza(new T.BoxGeometry(1.5, 0.8, 0.8), solido, 0, i * 0.9 + 0.5); break;
        case 'engranes':
            pieza(new T.TorusGeometry(1.4, 0.3, 16, 32), solido, 0, 1.8).rotation.z = Math.PI / 6;
            pieza(new T.TorusGeometry(1, 0.25, 16, 32), solido, 1.5, 0.8).rotation.z = -Math.PI / 3; break;
        case 'proyector':
            pieza(new T.CylinderGeometry(2, 2.5, 1, 8), solido, 0, 0.5);
            pieza(new T.OctahedronGeometry(1.2, 0),
                new T.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.6 }), 0, 2.5); break;
        case 'nodo':
            pieza(new T.SphereGeometry(1.3, 16, 16), solido, 0, 2);
            for (let i = 0; i < 5; i++) {
                const a = (i / 5) * Math.PI * 2;
                pieza(new T.CylinderGeometry(0.1, 0.1, 2, 6), plano, Math.sin(a) * 2, 2, Math.cos(a) * 2);
            } break;
        default:
            pieza(new T.BoxGeometry(3, 2, 2), solido, 0, 1);
            pieza(new T.SphereGeometry(0.8, 16, 16), plano, 0, 2.8);
    }
    return grupo;
}

function crearGalaxia() {
    const T = window.THREE;
    const contenedor = $('mapa-3d');
    const lienzo = $('map-canvas');

    const escena = new T.Scene();
    escena.background = new T.Color(0x020617);
    escena.fog = new T.FogExp2(0x020617, 0.007);

    const camara = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
    // Primero la cámara: OrbitControls toma esta posición como la vista inicial.
    camara.position.set(0, 58, 70);

    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true });
    render.setPixelRatio(Math.min(devicePixelRatio, 2));

    const etiquetas = new T.CSS2DRenderer();
    etiquetas.domElement.className = 'capa-etiquetas';
    contenedor.append(etiquetas.domElement);

    const controles = new T.OrbitControls(camara, lienzo);
    controles.enableDamping = true;
    controles.dampingFactor = 0.1;
    controles.rotateSpeed = 0.5;
    controles.enablePan = false;
    controles.minDistance = 45;
    controles.maxDistance = 140;
    controles.maxPolarAngle = Math.PI / 2.3;
    controles.minPolarAngle = Math.PI / 6;
    controles.target.set(0, 0, 6);
    controles.update();
    controles.saveState();
    $('reset-view-button').addEventListener('click', () => controles.reset());

    escena.add(new T.AmbientLight(0xaaaaff, 0.5), new T.HemisphereLight(0x00aaff, 0xff00aa, 0.4));
    const luz = new T.DirectionalLight(0x00ffcc, 0.8);
    luz.position.set(20, 30, 20);
    escena.add(luz);

    const rejilla = new T.GridHelper(300, 100, 0x38bdf8, 0x38bdf8);
    rejilla.material.opacity = 0.13;
    rejilla.material.transparent = true;
    rejilla.position.y = -10;
    escena.add(rejilla);

    const posiciones = new Float32Array(1800 * 3).map(() => (Math.random() - 0.5) * 300);
    const geoParticulas = new T.BufferGeometry();
    geoParticulas.setAttribute('position', new T.BufferAttribute(posiciones, 3));
    const particulas = new T.Points(geoParticulas,
        new T.PointsMaterial({ color: 0x00ffcc, size: 0.45, transparent: true, opacity: 0.7, depthWrite: false }));
    escena.add(particulas);

    const islas = catalogo.map((isla, i) => {
        // La isla 1 queda al frente y el recorrido avanza en círculo.
        const angulo = Math.PI / 2 - (i / catalogo.length) * Math.PI * 2;
        const grupo = new T.Group();
        grupo.position.set(Math.cos(angulo) * 38, (i % 2) * 3, Math.sin(angulo) * 38);

        const centro = crearCentro(isla.centro, new T.Color(isla.color));
        grupo.add(centro);

        const base = new T.Mesh(new T.CylinderGeometry(7, 7.4, 0.5, 6),
            new T.MeshPhongMaterial({ color: 0x15203b, flatShading: true }));
        base.position.y = -0.4;
        grupo.add(base);

        const total = isla.retos.length || 5;
        const nodos = Array.from({ length: total }, (_, j) => {
            const a = (j / total) * Math.PI * 2;
            const nodo = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 0.5, 6),
                new T.MeshBasicMaterial({ color: 0x334155 }));
            nodo.position.set(Math.cos(a) * 5, 0.1, Math.sin(a) * 5);
            grupo.add(nodo);
            return nodo;
        });

        const boton = el('button', { type: 'button', class: 'etiqueta-isla', style: `--color:${isla.color}`,
            onclick: () => abrir(isla) });
        const etiqueta = new T.CSS2DObject(boton);
        etiqueta.position.set(0, 7, 0);
        grupo.add(etiqueta);

        escena.add(grupo);
        grupo.traverse((o) => { o.userData.idIsla = isla.id; });
        return { isla, grupo, centro, nodos, boton, alturaBase: grupo.position.y };
    });

    function actualizar() {
        islas.forEach(({ isla, centro, nodos, boton }) => {
            const e = progreso.estadoIsla(isla.id);
            const abierta = e.desbloqueada;
            centro.traverse((m) => {
                if (!m.isMesh) return;
                m.userData.color ??= m.material.color.getHex();
                m.material.color.setHex(abierta ? m.userData.color : 0x475569);
                m.material.emissive?.setHex(abierta ? m.userData.color : 0x000000);
            });
            nodos.forEach((n, j) => n.material.color.set(
                j < e.hechos ? 0x00ffcc : (abierta ? isla.color : 0x334155)));
            boton.className = `etiqueta-isla ${e.estado}`;
            boton.replaceChildren(
                el('strong', { class: 'largo' }, `${isla.id}. ${isla.titulo}`),
                el('strong', { class: 'breve' }, `${isla.id} ${isla.corto}`),
                el('small', {}, e.estado === 'bloqueada' ? '🔒' :
                    e.estado === 'completada' ? '✓' :
                    e.estado === 'construccion' ? 'Pronto' : `${e.hechos}/${e.total}`));
            boton.setAttribute('aria-label', `Isla ${isla.id}, ${isla.titulo}. ${textoEstado(isla, e)}`);
        });
    }

    // Distingue un clic de un arrastre para girar la cámara.
    const rayo = new T.Raycaster();
    let inicio = null;
    lienzo.addEventListener('pointerdown', (ev) => { inicio = [ev.clientX, ev.clientY]; });
    lienzo.addEventListener('pointerup', (ev) => {
        if (!inicio || Math.hypot(ev.clientX - inicio[0], ev.clientY - inicio[1]) > 6) return;
        rayo.setFromCamera(new T.Vector2((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1), camara);
        const [golpe] = rayo.intersectObjects(islas.map((i) => i.grupo), true);
        if (golpe) abrir(catalogo.find((i) => i.id === golpe.object.userData.idIsla));
    });

    function ajustar() {
        camara.aspect = innerWidth / innerHeight;
        camara.updateProjectionMatrix();
        render.setSize(innerWidth, innerHeight);
        etiquetas.setSize(innerWidth, innerHeight);
    }
    addEventListener('resize', ajustar);

    const reloj = new T.Clock();
    let cuadro = null;
    function animar() {
        cuadro = requestAnimationFrame(animar);
        const t = reloj.getElapsedTime();
        islas.forEach(({ grupo, centro, alturaBase }, i) => {
            centro.rotation.y = t * 0.2;
            grupo.position.y = alturaBase + Math.sin(t * 0.4 + i) * 0.3;
        });
        particulas.rotation.y = t * 0.02;
        controles.update();
        render.render(escena, camara);
        etiquetas.render(escena, camara);
    }

    return {
        actualizar,
        encender() { ajustar(); if (cuadro === null) animar(); },
        apagar() { cancelAnimationFrame(cuadro); cuadro = null; },
    };
}

async function elegirVista() {
    if (vistaAmplia.matches) {
        try {
            cargando3d ??= cargarThree();
            await cargando3d;
            if (!vistaAmplia.matches) return;
            $('mapa-3d').hidden = false;
            galaxia ??= crearGalaxia();
            galaxia.actualizar();
            galaxia.encender();
            document.body.classList.add('con-3d');
            $('ruta').hidden = true;
            return;
        } catch (error) {
            console.warn('Vista 3D no disponible, se usa la ruta vertical.', error);
        }
    }
    galaxia?.apagar();
    $('mapa-3d').hidden = true;
    $('ruta').hidden = false;
    document.body.classList.remove('con-3d');
}

progreso.alCambiar(pintar);
vistaAmplia.addEventListener('change', elegirVista);
pintar();
elegirVista();
progreso.sincronizar();
registrarPWA(catalogo);
