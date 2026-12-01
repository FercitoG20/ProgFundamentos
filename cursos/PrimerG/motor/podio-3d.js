// Podio holográfico en Three.js (global THREE) con el trofeo de energía y los nombres del Top 3.
// Los nombres son HTML proyectado sobre cada pilar: nítidos, accesibles y visibles aun sin WebGL.

import { el } from './dom.js';

const PUESTOS = [
    { x: 0, alto: 1.5, clase: 'oro', oscuro: 0xfbbf24, claro: 0xb45309 },
    { x: -1.45, alto: 1.05, clase: 'plata', oscuro: 0xcbd5e1, claro: 0x475569 },
    { x: 1.45, alto: 0.75, clase: 'bronce', oscuro: 0xf08a4b, claro: 0x9a3412 },
];
const VAIVEN = 0.38;                 // radianes: gira suave sin cruzar los puestos
const PARTICULAS = 220;

export function crearPodio({ contenedor, lienzo, lista }) {
    // Se crean una sola vez; al actualizar solo cambia el texto.
    const etiquetas = PUESTOS.map((p, i) => {
        const nombre = el('strong', {}, 'Puesto libre');
        const detalle = el('small', {}, '—');
        const item = el('li', { class: `podio-nombre ${p.clase}` },
            el('b', { 'aria-label': `Lugar ${i + 1}` }, String(i + 1)), nombre, detalle);
        lista.append(item);
        return { item, nombre, detalle };
    });

    function actualizarNombres(top) {
        etiquetas.forEach(({ item, nombre, detalle }, i) => {
            const j = top[i];
            nombre.textContent = j ? `@${j.username}` : 'Puesto libre';
            // La portada pública no entrega el #PF a los visitantes.
            nombre.title = j ? [`@${j.username}`, j.player_id].filter(Boolean).join(' · ') : '';
            detalle.textContent = j ? `${j.bp.toLocaleString('es-MX')} BP` : '—';
            item.classList.toggle('yo', !!j?.yo);
        });
    }

    const sin3d = () => {
        contenedor.classList.add('sin-3d');
        etiquetas.forEach(({ item }) => item.removeAttribute('style'));
        return { actualizar: actualizarNombres };
    };

    const THREE = window.THREE;
    if (!THREE) return sin3d();
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true });
    } catch (error) {
        console.warn('Podio 3D no disponible.', error);
        return sin3d();
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    const mundo = new THREE.Group();
    escena.add(mundo);
    escena.add(new THREE.AmbientLight(0xffffff, 0.55));
    const foco = new THREE.DirectionalLight(0xffffff, 0.8);
    foco.position.set(2, 5, 4);
    escena.add(foco);

    const tintes = [];           // materiales que cambian con el tema
    const tinte = (material, oscuro, claro) => { tintes.push({ material, oscuro, claro }); return material; };
    const cian = (opacidad) => tinte(new THREE.MeshBasicMaterial({ transparent: true, opacity: opacidad, depthWrite: false }), 0x22d3ee, 0x0e7490);

    /* ---------- Pilares ---------- */
    PUESTOS.forEach((p) => {
        const geometria = new THREE.CylinderGeometry(0.6, 0.66, p.alto, 6);
        const cuerpo = new THREE.Mesh(geometria, tinte(new THREE.MeshStandardMaterial({
            transparent: true, opacity: 0.34, metalness: 0.35, roughness: 0.3, depthWrite: false,
        }), p.oscuro, p.claro));
        cuerpo.position.set(p.x, p.alto / 2, 0);
        const aristas = new THREE.LineSegments(new THREE.EdgesGeometry(geometria),
            tinte(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.95 }), p.oscuro, p.claro));
        aristas.position.copy(cuerpo.position);
        const corona = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 8, 48),
            tinte(new THREE.MeshBasicMaterial(), p.oscuro, p.claro));
        corona.rotation.x = Math.PI / 2;
        corona.position.set(p.x, p.alto + 0.02, 0);
        mundo.add(cuerpo, aristas, corona);
    });

    /* ---------- Plataforma ---------- */
    const aros = [2.35, 2.7].map((radio, i) => {
        const aro = new THREE.Mesh(new THREE.TorusGeometry(radio, 0.012, 6, 120, Math.PI * (i ? 1.55 : 2)), cian(i ? 0.5 : 0.75));
        aro.rotation.x = Math.PI / 2;
        mundo.add(aro);
        return aro;
    });
    const disco = new THREE.Mesh(new THREE.CircleGeometry(2.35, 64), cian(0.09));
    disco.rotation.x = -Math.PI / 2;
    disco.position.y = -0.01;
    mundo.add(disco);

    /* ---------- Trofeo de energía (detrás y por encima del primer lugar) ---------- */
    const trofeo = new THREE.Group();
    const oro = tinte(new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.25 }), 0xfbbf24, 0xd97706);
    const perfil = [[0.001, 0], [0.24, 0], [0.24, 0.05], [0.07, 0.09], [0.05, 0.24], [0.17, 0.32], [0.3, 0.5], [0.34, 0.7], [0.3, 0.7]]
        .map(([x, y]) => new THREE.Vector2(x, y));
    const copaMaterial = oro;
    copaMaterial.side = THREE.DoubleSide;
    trofeo.add(new THREE.Mesh(new THREE.LatheGeometry(perfil, 32), copaMaterial));
    [-1, 1].forEach((lado) => {
        const asa = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 28, Math.PI), oro);
        asa.position.set(lado * 0.3, 0.52, 0);
        asa.rotation.z = lado * -Math.PI / 2;
        trofeo.add(asa);
    });
    const nucleo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0),
        tinte(new THREE.MeshBasicMaterial({ wireframe: true }), 0x67e8f9, 0x1d4ed8));
    nucleo.position.y = 0.95;
    trofeo.add(nucleo);
    const orbitas = [0, 1].map((i) => {
        const orbita = new THREE.Mesh(new THREE.TorusGeometry(0.55 + i * 0.12, 0.008, 6, 90), cian(0.7));
        orbita.position.y = 0.45;
        orbita.rotation.set(Math.PI / 2 + (i ? -0.5 : 0.4), 0, 0);
        trofeo.add(orbita);
        return orbita;
    });
    trofeo.position.set(0, 2.55, -0.9);
    mundo.add(trofeo);

    /* ---------- Partículas ascendentes ---------- */
    const posiciones = new Float32Array(PARTICULAS * 3);
    const velocidades = Array.from({ length: PARTICULAS }, () => 0.12 + Math.random() * 0.35);
    for (let i = 0; i < PARTICULAS; i++) {
        const angulo = Math.random() * Math.PI * 2;
        const radio = 0.5 + Math.random() * 2.3;
        posiciones.set([Math.cos(angulo) * radio, Math.random() * 3.6, Math.sin(angulo) * radio], i * 3);
    }
    const nube = new THREE.BufferGeometry();
    nube.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
    const polvo = tinte(new THREE.PointsMaterial({ size: 0.035, transparent: true, opacity: 0.85, depthWrite: false }), 0x7dd3fc, 0x2563eb);
    mundo.add(new THREE.Points(nube, polvo));

    function pintarTema() {
        const claro = document.documentElement.dataset.theme === 'light';
        tintes.forEach(({ material, oscuro, claro: tono }) => material.color.set(claro ? tono : oscuro));
        // La mezcla aditiva desaparece sobre fondo claro.
        polvo.blending = claro ? THREE.NormalBlending : THREE.AdditiveBlending;
        polvo.needsUpdate = true;
        oro.emissive.set(claro ? 0x3a2000 : 0x5a3d00);
        dibujar();
    }

    /* ---------- Cámara y nombres ---------- */
    let ancho = 0;
    let alto = 0;
    const punto = new THREE.Vector3();

    function ajustar() {
        ancho = contenedor.clientWidth;
        alto = contenedor.clientHeight;
        if (!ancho || !alto) return;
        renderer.setSize(ancho, alto, false);
        camara.aspect = ancho / alto;
        // Distancia que encuadra a lo ancho (3 pilares) y a lo alto (podio y trofeo).
        const tangente = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
        const distancia = Math.max(2.35 / (tangente * camara.aspect), 2.25 / tangente) + 0.9;
        camara.position.set(0, 1.5 + distancia * 0.22, distancia);
        camara.lookAt(0, 1.47, 0);
        camara.updateProjectionMatrix();
        dibujar();
    }

    function colocarNombres() {
        mundo.updateMatrixWorld();
        let centro = null;                       // el primer lugar se coloca antes que los lados
        etiquetas.forEach(({ item }, i) => {
            const p = PUESTOS[i];
            punto.set(p.x, p.alto + 0.12, 0).applyMatrix4(mundo.matrixWorld).project(camara);
            const medio = item.offsetWidth / 2;
            let x = ((punto.x + 1) / 2) * ancho;
            // En pantallas bajas o angostas los laterales se apartan para no tapar al primero.
            if (centro) x = Math[p.x < 0 ? 'min' : 'max'](x, centro.x + Math.sign(p.x) * (centro.medio + medio + 4));
            x = Math.min(ancho - medio - 2, Math.max(medio + 2, x));
            centro ??= { x, medio };
            const y = ((1 - punto.y) / 2) * alto;
            item.style.transform = `translate(${x - medio}px, ${y - item.offsetHeight}px)`;
        });
    }

    function dibujar() {
        if (!ancho) return;
        renderer.render(escena, camara);
        colocarNombres();
    }

    /* ---------- Animación e interacción ---------- */
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    let cuadro = 0;
    let anterior = 0;
    let fase = 0;
    let arrastre = 0;                // giro añadido por el usuario
    let toque = null;

    const animado = () => visible && !document.hidden && !quieto.matches;

    function animar(ahora) {
        cuadro = 0;
        const dt = Math.min(0.05, (ahora - (anterior || ahora)) / 1000);
        anterior = ahora;
        if (!toque) {
            fase += dt;
            arrastre *= Math.pow(0.3, dt);          // regresa solo al frente
        }
        mundo.rotation.y = Math.sin(fase * 0.45) * VAIVEN + arrastre;
        trofeo.rotation.y += dt * 0.8;
        trofeo.position.y = 2.55 + Math.sin(fase * 1.6) * 0.07;
        nucleo.rotation.x += dt * 1.4;
        nucleo.rotation.y -= dt * 1.1;
        orbitas[0].rotation.z += dt * 0.9;
        orbitas[1].rotation.z -= dt * 0.6;
        aros[1].rotation.z -= dt * 0.35;
        for (let i = 0; i < PARTICULAS; i++) {
            const y = i * 3 + 1;
            posiciones[y] = (posiciones[y] + velocidades[i] * dt) % 3.6;
        }
        nube.attributes.position.needsUpdate = true;
        dibujar();
        seguir();
    }

    function seguir() {
        if (!cuadro && animado()) cuadro = requestAnimationFrame(animar);
    }
    function reanudar() { anterior = 0; seguir(); }

    // Arrastre horizontal; el desplazamiento vertical sigue siendo de la página (touch-action: pan-y).
    lienzo.addEventListener('pointerdown', (ev) => {
        toque = { x: ev.clientX, inicio: arrastre };
        lienzo.setPointerCapture(ev.pointerId);
    });
    lienzo.addEventListener('pointermove', (ev) => {
        if (!toque) return;
        arrastre = Math.max(-1, Math.min(1, toque.inicio + (ev.clientX - toque.x) / 220));
        if (!animado()) {
            mundo.rotation.y = arrastre;
            dibujar();
        }
    });
    ['pointerup', 'pointercancel'].forEach((tipo) => lienzo.addEventListener(tipo, () => { toque = null; }));

    lienzo.addEventListener('webglcontextlost', (ev) => ev.preventDefault());
    lienzo.addEventListener('webglcontextrestored', () => { ajustar(); reanudar(); });
    new ResizeObserver(ajustar).observe(contenedor);
    new IntersectionObserver(([entrada]) => { visible = entrada.isIntersecting; reanudar(); }).observe(contenedor);
    document.addEventListener('visibilitychange', reanudar);
    quieto.addEventListener?.('change', reanudar);
    window.addEventListener('pf:tema', pintarTema);
    document.fonts?.ready.then(dibujar);

    pintarTema();
    ajustar();
    seguir();

    return {
        actualizar(top) {
            actualizarNombres(top);
            dibujar();
        },
    };
}
