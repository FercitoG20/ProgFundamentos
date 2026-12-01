// Visualizadores 3D de las tarjetas de la Ruta de Aprendizaje (Three.js global):
//   1) árbol de decisión y compuertas lógicas  2) matriz de memoria, pila y arreglo  3) clases y módulos.
// Los tres comparten UN solo contexto WebGL: cada tarjeta recibe una copia en su propio canvas 2D.
// Solo se construyen y animan las que están a la vista.

const CUADRO_MS = 1000 / 30;

const PALETAS = {
    1: {
        dark: { solido: 0x1d6fd8, linea: 0x2f5ea8, brillo: 0x22d3ee, alterno: 0x60a5fa, claro: 0xe0f7ff },
        light: { solido: 0x2563eb, linea: 0x8aa6d8, brillo: 0x0891b2, alterno: 0x1d4ed8, claro: 0x0f172a },
    },
    2: {
        dark: { solido: 0x0f9f78, linea: 0x1f7f78, brillo: 0x34f5c0, alterno: 0x22c3e6, claro: 0xe6fffa },
        light: { solido: 0x10a37a, linea: 0x6aa9a0, brillo: 0x047857, alterno: 0x0e7490, claro: 0x064e3b },
    },
    3: {
        dark: { solido: 0x5b54e0, linea: 0x6d5fc4, brillo: 0xb79cff, alterno: 0x818cf8, claro: 0xf3efff },
        light: { solido: 0x6366f1, linea: 0x9d95d8, brillo: 0x7c3aed, alterno: 0x4338ca, claro: 0x1e1b4b },
    },
};

/** Herramientas comunes de una escena: materiales que cambian de color con el tema y piezas básicas. */
function taller(THREE) {
    const grupo = new THREE.Group();
    const tintes = [];
    const tenir = (material, tono, emisivo = 0) => {
        const registro = { material, tono, emisivo };
        tintes.push(registro);
        return registro;
    };
    const solido = (tono, opacidad = 1, emisivo = 0.28) => {
        const material = new THREE.MeshStandardMaterial({
            metalness: 0.35, roughness: 0.32, transparent: opacidad < 1, opacity: opacidad, depthWrite: opacidad >= 1,
        });
        tenir(material, tono, emisivo);
        return material;
    };
    const plano = (tono, opacidad = 1) => {
        const material = new THREE.MeshBasicMaterial({ transparent: opacidad < 1, opacity: opacidad, depthWrite: opacidad >= 1 });
        tenir(material, tono);
        return material;
    };
    /** Pieza con aristas marcadas; devuelve el grupo con .cuerpo y .aristas para animarlos. */
    function pieza(geometria, { tono = 'solido', borde = 'brillo', opacidad = 0.85, en = [0, 0, 0], padre = grupo } = {}) {
        const nodo = new THREE.Group();
        nodo.cuerpo = new THREE.Mesh(geometria, solido(tono, opacidad));
        const lineas = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8 });
        tenir(lineas, borde);
        nodo.aristas = new THREE.LineSegments(new THREE.EdgesGeometry(geometria, 25), lineas);
        nodo.add(nodo.cuerpo, nodo.aristas);
        nodo.position.set(...en);
        padre.add(nodo);
        return nodo;
    }
    /** Barra delgada entre dos puntos (las líneas de WebGL solo miden 1 px). */
    function barra(a, b, material, radio = 0.028, padre = grupo) {
        const inicio = new THREE.Vector3(...a);
        const direccion = new THREE.Vector3(...b).sub(inicio);
        const malla = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, direccion.length(), 8), material);
        malla.position.copy(inicio).addScaledVector(direccion, 0.5);
        malla.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direccion.normalize());
        padre.add(malla);
        return malla;
    }
    return { grupo, tintes, tenir, solido, plano, pieza, barra };
}

/* ====================================================== 1er Grado: decisiones y compuertas */
function escenaLogica(THREE) {
    const t = taller(THREE);
    const { grupo, pieza, barra, plano } = t;

    const rombo = (r) => new THREE.OctahedronGeometry(r);
    const caja = () => new THREE.BoxGeometry(0.78, 0.46, 0.34);
    // Compuertas: AND (frente redondo) y OR (punta), mirando hacia abajo.
    const compuerta = (o) => {
        const f = new THREE.Shape();
        f.moveTo(-0.46, 0.34);
        if (o) {
            f.quadraticCurveTo(0, 0.14, 0.46, 0.34);
            f.quadraticCurveTo(0.42, -0.16, 0, -0.42);
            f.quadraticCurveTo(-0.42, -0.16, -0.46, 0.34);
        } else {
            f.lineTo(0.46, 0.34);
            f.lineTo(0.46, -0.02);
            f.absarc(0, -0.02, 0.46, 0, Math.PI, true);
            f.lineTo(-0.46, 0.34);
        }
        const g = new THREE.ExtrudeGeometry(f, { depth: 0.24, bevelEnabled: false, curveSegments: 16 });
        g.translate(0, 0, -0.12);
        return g;
    };

    const sitios = {
        raiz: [0, 1.85, 0], si: [-1.9, 0.65, 0.25], no: [1.9, 0.65, 0.25],
        h0: [-2.85, -0.55, 0], h1: [-0.95, -0.55, 0.35], h2: [0.95, -0.55, 0.35], h3: [2.85, -0.55, 0],
        and: [-1.9, -1.75, 0.15], or: [1.9, -1.75, 0.15], salida: [0, -1.95, 0.4],
    };
    const nodos = {
        raiz: pieza(rombo(0.48), { en: sitios.raiz }),
        si: pieza(rombo(0.37), { en: sitios.si }), no: pieza(rombo(0.37), { en: sitios.no }),
        and: pieza(compuerta(false), { tono: 'alterno', en: sitios.and }),
        or: pieza(compuerta(true), { tono: 'alterno', en: sitios.or }),
        salida: pieza(new THREE.IcosahedronGeometry(0.3, 0), { tono: 'brillo', en: sitios.salida }),
    };
    ['h0', 'h1', 'h2', 'h3'].forEach((k) => { nodos[k] = pieza(caja(), { en: sitios[k] }); });

    // Conectores en codo, como en un diagrama de flujo.
    const enlaces = {};
    [['raiz', 'si'], ['raiz', 'no'], ['si', 'h0'], ['si', 'h1'], ['no', 'h2'], ['no', 'h3'],
        ['h0', 'and'], ['h1', 'and'], ['h2', 'or'], ['h3', 'or'], ['and', 'salida'], ['or', 'salida']].forEach(([a, b]) => {
        const [ax, ay, az] = sitios[a];
        const [bx, by, bz] = sitios[b];
        const medio = (ay + by) / 2;
        const ruta = b === 'salida'
            ? [[ax, ay - 0.35, az], [ax, by, az], [bx, by, bz]]
            : [[ax, ay, az], [ax, medio, az], [bx, medio, bz], [bx, by, bz]];
        const material = plano('linea');
        ruta.slice(1).forEach((p, i) => barra(ruta[i], p, material));
        enlaces[`${a}-${b}`] = { material, ruta: ruta.map((p) => new THREE.Vector3(...p)) };
    });

    const pulso = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), plano('claro'));
    const aura = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), plano('brillo', 0.3));
    pulso.add(aura);
    grupo.add(pulso);

    const caminos = [['raiz', 'si', 'h0', 'and', 'salida'], ['raiz', 'no', 'h2', 'or', 'salida'],
        ['raiz', 'si', 'h1', 'and', 'salida'], ['raiz', 'no', 'h3', 'or', 'salida']];
    const colores = { linea: new THREE.Color(), brillo: new THREE.Color() };

    return {
        ...t, ancho: 7.2, alto: 5.4, vista: [0.12, 0],
        tema(p) { colores.linea.set(p.linea); colores.brillo.set(p.brillo); },
        actualizar(tiempo) {
            const ciclo = tiempo / 2.8;
            const camino = caminos[Math.floor(ciclo) % caminos.length];
            const avance = (ciclo % 1) * (camino.length - 1) * 1.08;
            const tramo = Math.min(camino.length - 2, Math.floor(avance));
            Object.values(enlaces).forEach((e) => e.material.color.copy(colores.linea));
            camino.slice(1).forEach((b, i) => {
                if (i <= tramo) enlaces[`${camino[i]}-${b}`].material.color.copy(colores.brillo);
            });
            const { ruta } = enlaces[`${camino[tramo]}-${camino[tramo + 1]}`];
            const u = Math.min(1, avance - tramo) * (ruta.length - 1);
            const i = Math.min(ruta.length - 2, Math.floor(u));
            pulso.position.lerpVectors(ruta[i], ruta[i + 1], u - i);
            aura.scale.setScalar(1 + Math.sin(tiempo * 9) * 0.18);
            Object.entries(nodos).forEach(([clave, n]) => {
                const posicion = camino.indexOf(clave);
                const activo = posicion >= 0 && posicion <= tramo + (avance - tramo > 0.9 ? 1 : 0);
                n.scale.setScalar(activo ? 1.16 : 1);
                n.cuerpo.material.emissiveIntensity = activo ? 2.4 : 1;
            });
            ['raiz', 'si', 'no'].forEach((k, j) => { nodos[k].rotation.y = tiempo * (0.6 + j * 0.15); });
            nodos.salida.rotation.set(tiempo * 0.8, tiempo, 0);
        },
    };
}

/* ====================================================== 2do Grado: matriz, pila y arreglo */
function escenaDatos(THREE) {
    const t = taller(THREE);
    const { grupo, pieza, barra, plano } = t;

    const bloque = new THREE.BoxGeometry(0.58, 0.58, 0.58);
    const celdas = [];                                   // matriz 4 × 3 × 2
    for (let z = 1; z >= 0; z--) {
        for (let y = 2; y >= 0; y--) {
            for (let x = 0; x < 4; x++) {
                const base = [-2.75 + x * 0.75, -0.45 + y * 0.75, -0.45 + z * 0.75];
                const n = pieza(bloque, { opacidad: 0.42, borde: (x + y + z) % 2 ? 'alterno' : 'brillo', en: base });
                celdas.push({ n, base });
            }
        }
    }

    const losa = new THREE.BoxGeometry(1.35, 0.26, 1.05); // pila LIFO
    const pila = Array.from({ length: 5 }, (_, i) =>
        pieza(losa, { tono: i % 2 ? 'alterno' : 'solido', en: [2.15, -0.75 + i * 0.4, 0] }));
    const guia = plano('linea');
    [-0.82, 0.82].forEach((dx) => barra([2.15 + dx, -0.95, 0], [2.15 + dx, 1.35, 0], guia));
    barra([1.33, -0.95, 0], [2.97, -0.95, 0], guia);

    const casilla = new THREE.BoxGeometry(0.52, 0.42, 0.42); // arreglo
    const arreglo = Array.from({ length: 8 }, (_, i) =>
        pieza(casilla, { tono: 'alterno', opacidad: 0.5, en: [-2.35 + i * 0.6, -1.72, 0.55] }));
    const puntero = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 4), plano('claro'));
    puntero.rotation.x = Math.PI;
    grupo.add(puntero);

    // Bus de datos entre la matriz y la pila.
    const bus = [[-0.1, 0.3, 0], [0.55, 0.3, 0], [0.55, 0.95, 0], [1.4, 0.95, 0]].map((p) => new THREE.Vector3(...p));
    const cable = plano('linea');
    bus.slice(1).forEach((p, i) => barra(bus[i].toArray(), p.toArray(), cable));
    const dato = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), plano('claro'));
    grupo.add(dato);

    return {
        ...t, ancho: 7, alto: 5.1, vista: [0.34, -0.42],
        tema() {},
        actualizar(tiempo) {
            const activa = Math.floor(tiempo * 3.2) % celdas.length;
            celdas.forEach(({ n, base }, i) => {
                const distancia = (activa - i + celdas.length) % celdas.length;
                const calor = distancia < 4 ? 1 - distancia / 4 : 0;
                n.position.set(base[0], base[1], base[2] + calor * 0.22);
                n.scale.setScalar(1 + calor * 0.12);
                n.cuerpo.material.opacity = 0.34 + calor * 0.6;
                n.cuerpo.material.emissiveIntensity = 0.8 + calor * 2.2;
            });
            // La cima de la pila sale (pop) y vuelve a entrar (push).
            const cima = pila[pila.length - 1];
            const salto = Math.max(0, Math.sin(tiempo * 1.5));
            cima.position.y = -0.75 + 4 * 0.4 + salto * 0.75;
            cima.rotation.y = salto * 0.7;
            cima.cuerpo.material.emissiveIntensity = 1 + salto * 1.8;

            const indice = Math.floor(tiempo * 1.7) % arreglo.length;
            arreglo.forEach((n, i) => {
                n.position.y = -1.72 + (i === indice ? 0.14 : 0);
                n.cuerpo.material.opacity = i === indice ? 0.95 : 0.45;
                n.cuerpo.material.emissiveIntensity = i === indice ? 2.4 : 0.9;
            });
            puntero.position.set(arreglo[indice].position.x, -1.14 + Math.sin(tiempo * 6) * 0.04, 0.55);

            const u = ((tiempo * 0.7) % 1) * (bus.length - 1);
            const i = Math.min(bus.length - 2, Math.floor(u));
            dato.position.lerpVectors(bus[i], bus[i + 1], u - i);
            dato.rotation.set(tiempo * 3, tiempo * 2, 0);
        },
    };
}

/* ====================================================== 3er Grado: clases, cápsulas y módulos */
function escenaObjetos(THREE) {
    const t = taller(THREE);
    const { grupo, pieza, barra, plano, solido } = t;

    // Clase base como diagrama UML: nombre, atributos y métodos.
    const base = new THREE.Group();
    base.position.set(0, 1.25, 0);
    grupo.add(base);
    [[0.42, 0.45, 'brillo', 0.9], [0.4, -0.02, 'solido', 0.72], [0.4, -0.48, 'solido', 0.72]].forEach(([h, y, tono, opacidad], i) => {
        pieza(new THREE.BoxGeometry(2.3, h, 0.6), { tono, opacidad, en: [0, y, 0], padre: base });
        const renglon = plano('claro', 0.85);
        [[-0.78, i ? 0.35 : 0.9], [-0.78, i ? 0.95 : 0]].slice(0, i ? 2 : 1).forEach(([x, largo], j) => {
            const dy = i ? 0.08 - j * 0.15 : 0;
            barra([i ? x : -0.45, y + dy, 0.32], [i ? x + largo : 0.45, y + dy, 0.32], renglon, 0.022, base);
        });
    });

    // Herencia: las tres subclases apuntan con un triángulo a la clase base.
    const lineas = plano('linea');
    barra([0, 0.42, 0], [0, -0.15, 0], lineas);
    barra([-2.25, -0.15, 0], [2.25, -0.15, 0], lineas);
    [-2.25, 0, 2.25].forEach((x) => barra([x, -0.15, 0], [x, -0.75, 0], lineas));
    const flecha = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.28, 3), plano('brillo'));
    flecha.position.set(0, 0.48, 0);
    grupo.add(flecha);

    // Encapsulamiento: un dato protegido dentro de su carcasa.
    const carcasa = pieza(new THREE.BoxGeometry(1.25, 1.05, 0.9), { opacidad: 0.2, en: [-2.25, -1.35, 0] });
    const secreto = pieza(new THREE.IcosahedronGeometry(0.28, 0), { tono: 'brillo', opacidad: 1, en: [-2.25, -1.35, 0] });

    // Composición: cuatro módulos que se separan y vuelven a ensamblarse.
    const modulo = new THREE.BoxGeometry(0.54, 0.46, 0.6);
    const partes = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy], i) => ({
        sx, sy, n: pieza(modulo, { tono: i % 3 ? 'solido' : 'alterno', en: [0, -1.35, 0] }),
    }));

    // Cápsula (instancia): dos mitades de distinto tono.
    function capsula(radio, largo) {
        const c = new THREE.Group();
        [1, -1].forEach((lado) => {
            const material = solido(lado > 0 ? 'brillo' : 'alterno', 0.92);
            const tubo = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, largo / 2, 24, 1, true), material);
            tubo.position.y = (lado * largo) / 4;
            const tapa = new THREE.Mesh(new THREE.SphereGeometry(radio, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), material);
            tapa.position.y = (lado * largo) / 2;
            if (lado < 0) tapa.rotation.x = Math.PI;
            c.add(tubo, tapa);
        });
        grupo.add(c);
        return c;
    }
    const objeto = capsula(0.34, 0.55);
    objeto.position.set(2.25, -1.35, 0);
    const instancias = [capsula(0.16, 0.26), capsula(0.13, 0.22)];

    const orbita = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.012, 6, 120), plano('linea', 0.7));
    orbita.position.set(0, 1.2, 0);
    orbita.rotation.x = 1.36;
    grupo.add(orbita);

    return {
        ...t, ancho: 7, alto: 5.4, vista: [0.2, -0.22],
        tema() {},
        actualizar(tiempo) {
            base.position.y = 1.25 + Math.sin(tiempo * 1.2) * 0.07;
            secreto.rotation.set(tiempo * 0.9, tiempo * 1.2, 0);
            carcasa.rotation.y = Math.sin(tiempo * 0.7) * 0.5;
            const separado = Math.max(0, Math.sin(tiempo * 1.1)) ** 2 * 0.34;
            partes.forEach(({ sx, sy, n }) => {
                n.position.set(sx * (0.28 + separado), -1.35 + sy * (0.24 + separado * 0.7), separado * sx * sy);
                n.rotation.y = separado * sx;
                n.cuerpo.material.emissiveIntensity = separado < 0.02 ? 2 : 0.9;
            });
            objeto.rotation.set(0.35, 0, tiempo * 0.9);
            instancias.forEach((c, i) => {
                const a = tiempo * 0.75 + i * Math.PI;
                // Misma elipse que el anillo, inclinada.
                c.position.set(Math.cos(a) * 1.95, 1.2 + Math.sin(a) * 1.95 * Math.cos(1.36), Math.sin(a) * 1.95 * Math.sin(1.36));
                c.rotation.set(a, 0, a * 1.4);
            });
        },
    };
}

const ESCENAS = { 1: escenaLogica, 2: escenaDatos, 3: escenaObjetos };

export function crearVisualesGrado(contenedores) {
    const lista = [...contenedores];
    if (!lista.length) return;
    const sin3d = () => lista.forEach((c) => c.classList.add('sin-3d'));
    const THREE = window.THREE;
    if (!THREE) return sin3d();

    let renderer = null;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
    const claro = () => document.documentElement.dataset.theme === 'light';

    const vistas = lista.map((contenedor) => {
        const lienzo = contenedor.querySelector('canvas');
        return {
            contenedor, lienzo, pincel: lienzo.getContext('2d'), grado: Number(contenedor.dataset.visual),
            visible: false, escena: null, cursor: { x: 0, y: 0 }, suave: { x: 0, y: 0 },
        };
    });

    function pintarTema(v) {
        const paleta = PALETAS[v.grado][claro() ? 'light' : 'dark'];
        v.escena.tintes.forEach(({ material, tono, emisivo }) => {
            material.color.set(paleta[tono]);
            // En claro se emite menos luz para no lavar los colores.
            material.emissive?.set(paleta[tono]).multiplyScalar(emisivo * (claro() ? 0.35 : 1));
        });
        v.escena.tema(paleta);
    }

    /** La escena se arma la primera vez que su tarjeta se acerca a la pantalla. */
    function preparar(v) {
        if (v.escena) return true;
        try {
            renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: true });
        } catch (error) {
            console.warn('Visualizadores 3D no disponibles.', error);
            sin3d();
            return false;
        }
        const e = ESCENAS[v.grado](THREE);
        const mundo = new THREE.Scene();
        mundo.add(e.grupo, new THREE.AmbientLight(0xffffff, 0.65));
        const foco = new THREE.DirectionalLight(0xffffff, 0.7);
        foco.position.set(-2, 4, 5);
        mundo.add(foco);
        v.escena = Object.assign(e, { mundo, camara: new THREE.PerspectiveCamera(30, 2, 0.1, 60) });
        pintarTema(v);
        return true;
    }

    const medida = new THREE.Vector2();
    function dibujar(v, tiempo) {
        if (!preparar(v)) return;
        const densidad = Math.min(window.devicePixelRatio, 1.75);
        const w = Math.round(v.contenedor.clientWidth * densidad);
        const h = Math.round(v.contenedor.clientHeight * densidad);
        if (!w || !h) return;
        const { camara, grupo, mundo, vista } = v.escena;
        renderer.getSize(medida);
        if (medida.x !== w || medida.y !== h) renderer.setSize(w, h, false);
        if (v.lienzo.width !== w || v.lienzo.height !== h) {
            v.lienzo.width = w;
            v.lienzo.height = h;
        }
        camara.aspect = w / h;
        const tangente = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
        camara.position.z = Math.max(v.escena.alto / 2 / tangente, v.escena.ancho / 2 / (tangente * camara.aspect)) + 0.8;
        camara.updateProjectionMatrix();
        grupo.rotation.set(
            vista[0] - v.suave.y * 0.22,
            vista[1] + Math.sin(tiempo * 0.45) * 0.2 + v.suave.x * 0.35, 0);
        v.escena.actualizar(tiempo);
        renderer.render(mundo, camara);
        v.pincel.clearRect(0, 0, w, h);
        v.pincel.drawImage(renderer.domElement, 0, 0);
    }

    let cuadro = 0;
    let anterior = 0;
    let tiempo = 1.6;                 // instante inicial: ya hay un camino encendido
    const activas = () => (document.hidden || quieto.matches ? [] : vistas.filter((v) => v.visible));

    function animar(ahora) {
        cuadro = 0;
        const paso = ahora - (anterior || ahora - CUADRO_MS);
        if (paso >= CUADRO_MS - 2) {
            const dt = Math.min(0.06, paso / 1000);
            anterior = ahora;
            tiempo += dt;
            activas().forEach((v) => {
                v.suave.x += (v.cursor.x - v.suave.x) * Math.min(1, dt * 7);
                v.suave.y += (v.cursor.y - v.suave.y) * Math.min(1, dt * 7);
                dibujar(v, tiempo);
            });
        }
        seguir();
    }
    function seguir() {
        if (!cuadro && activas().length) cuadro = requestAnimationFrame(animar);
    }
    const redibujar = () => vistas.filter((v) => v.visible).forEach((v) => dibujar(v, tiempo));
    function reanudar() { anterior = 0; redibujar(); seguir(); }

    const observador = new IntersectionObserver((entradas) => {
        entradas.forEach((entrada) => {
            const v = vistas.find((x) => x.contenedor === entrada.target);
            v.visible = entrada.isIntersecting;
        });
        reanudar();
    }, { rootMargin: '80px' });
    const tamano = new ResizeObserver(redibujar);

    vistas.forEach((v) => {
        observador.observe(v.contenedor);
        tamano.observe(v.contenedor);
        // La inclinación sigue al cursor o al dedo sobre toda la tarjeta, sin bloquear el desplazamiento.
        const tarjeta = v.contenedor.closest('.course-card') || v.contenedor;
        tarjeta.addEventListener('pointermove', (ev) => {
            const caja = v.contenedor.getBoundingClientRect();
            v.cursor.x = Math.max(-1, Math.min(1, ((ev.clientX - caja.left) / caja.width) * 2 - 1));
            v.cursor.y = Math.max(-1, Math.min(1, -(((ev.clientY - caja.top) / caja.height) * 2 - 1)));
        }, { passive: true });
        ['pointerleave', 'pointercancel'].forEach((tipo) => tarjeta.addEventListener(tipo, () => { v.cursor = { x: 0, y: 0 }; }));
    });

    window.addEventListener('pf:tema', () => {
        vistas.filter((v) => v.escena).forEach(pintarTema);
        redibujar();
    });
    document.addEventListener('visibilitychange', reanudar);
    quieto.addEventListener?.('change', reanudar);
}
