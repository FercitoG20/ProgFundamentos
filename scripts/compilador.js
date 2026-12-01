// Compilador Multi-Lenguaje: editor, JavaScript en un Web Worker (funciona sin conexión)
// y el resto de lenguajes en api/compilar.php.
const API = '/AppCurso/api/compilar.php';
const LLAVE = 'pf-compilador';
const LIMITE_JS_MS = 3000;
const SANGRIA = '    ';

/* ------------------------------------------------------------- Plantillas */

const LENGUAJES = {
    javascript: {
        archivo: 'main.js',
        ejemplo: String.raw`// JavaScript: se ejecuta en tu navegador, incluso sin conexión.
function saludar(nombre) {
    return "¡Hola, " + nombre + "!";
}

console.log("Hola Mundo");

// readline() lee una línea del panel "Entrada (stdin)".
const nombre = readline() || "programador";
console.log(saludar(nombre));

for (let i = 1; i <= 3; i++) {
    console.log("Vuelta", i);
}
`,
    },
    python: {
        archivo: 'main.py',
        ejemplo: String.raw`def saludar(nombre):
    return f"¡Hola, {nombre}!"


def main():
    print("Hola Mundo")

    # input() lee una línea del panel "Entrada (stdin)".
    try:
        nombre = input()
    except EOFError:
        nombre = ""
    print(saludar(nombre or "programador"))

    for i in range(1, 4):
        print("Vuelta", i)


if __name__ == "__main__":
    main()
`,
    },
    c: {
        archivo: 'main.c',
        ejemplo: String.raw`#include <stdio.h>
#include <string.h>

int main(void) {
    char nombre[64] = "";

    printf("Hola Mundo\n");

    /* fgets lee una línea del panel "Entrada (stdin)". */
    if (fgets(nombre, sizeof nombre, stdin) != NULL) {
        nombre[strcspn(nombre, "\r\n")] = '\0';
    }
    printf("¡Hola, %s!\n", nombre[0] ? nombre : "programador");

    for (int i = 1; i <= 3; i++) {
        printf("Vuelta %d\n", i);
    }
    return 0;
}
`,
    },
    cpp: {
        archivo: 'main.cpp',
        ejemplo: String.raw`#include <iostream>
#include <string>

int main() {
    std::cout << "Hola Mundo" << std::endl;

    // getline lee una línea del panel "Entrada (stdin)".
    std::string nombre;
    std::getline(std::cin, nombre);
    if (nombre.empty()) {
        nombre = "programador";
    }
    std::cout << "¡Hola, " << nombre << "!" << std::endl;

    for (int i = 1; i <= 3; i++) {
        std::cout << "Vuelta " << i << std::endl;
    }
    return 0;
}
`,
    },
    java: {
        archivo: 'Main.java',
        ejemplo: String.raw`import java.util.Scanner;

public class Main {
    static String saludar(String nombre) {
        return "¡Hola, " + nombre + "!";
    }

    public static void main(String[] args) {
        System.out.println("Hola Mundo");

        // Scanner lee del panel "Entrada (stdin)".
        Scanner entrada = new Scanner(System.in);
        String nombre = entrada.hasNextLine() ? entrada.nextLine() : "";
        System.out.println(saludar(nombre.isEmpty() ? "programador" : nombre));

        for (int i = 1; i <= 3; i++) {
            System.out.println("Vuelta " + i);
        }
    }
}
`,
    },
    php: {
        archivo: 'main.php',
        ejemplo: String.raw`<?php

function saludar(string $nombre): string
{
    return "¡Hola, $nombre!";
}

echo "Hola Mundo", PHP_EOL;

// fgets(STDIN) lee una línea del panel "Entrada (stdin)".
$nombre = trim((string) fgets(STDIN));
echo saludar($nombre !== '' ? $nombre : 'programador'), PHP_EOL;

for ($i = 1; $i <= 3; $i++) {
    echo "Vuelta $i", PHP_EOL;
}
`,
    },
};

/* --------------------------------------------------------------- Interfaz */

const $ = (id) => document.getElementById(id);
const fuente = $('comp-fuente');
const numeros = $('comp-numeros');
const stdin = $('comp-stdin');
const salida = $('comp-salida');
const botonEjecutar = $('comp-ejecutar');
const pestanas = [...document.querySelectorAll('[data-lenguaje]')];

/** Cada lenguaje conserva su código; todo se recuerda en este navegador. */
function leerGuardado() {
    try {
        return JSON.parse(localStorage.getItem(LLAVE)) || {};
    } catch {
        return {};
    }
}
const guardado = leerGuardado();
const estado = {
    lenguaje: Object.hasOwn(LENGUAJES, guardado.lenguaje) ? guardado.lenguaje : 'javascript',
    codigos: guardado.codigos || {},
    stdin: guardado.stdin || '',
};

let espera = 0;
function guardar() {
    clearTimeout(espera);
    espera = 0;
    try { localStorage.setItem(LLAVE, JSON.stringify(estado)); } catch { /* sin almacenamiento */ }
}
function guardarPronto() {
    clearTimeout(espera);
    espera = setTimeout(guardar, 400);
}

let lineas = 0;
function numerar() {
    const total = fuente.value.split('\n').length;
    if (total !== lineas) {
        lineas = total;
        numeros.textContent = Array.from({ length: total }, (_, i) => i + 1).join('\n');
    }
    numeros.scrollTop = fuente.scrollTop;
}

function elegir(lenguaje) {
    estado.lenguaje = lenguaje;
    pestanas.forEach((p) => {
        const activa = p.dataset.lenguaje === lenguaje;
        p.setAttribute('aria-selected', String(activa));
        p.tabIndex = activa ? 0 : -1;
        // Solo desplaza la fila de lenguajes, nunca la página.
        if (activa) {
            const fila = p.parentElement;
            fila.scrollLeft = p.offsetLeft - (fila.clientWidth - p.offsetWidth) / 2;
        }
    });
    $('comp-editor').setAttribute('aria-labelledby', `tab-${lenguaje}`);
    $('comp-archivo').textContent = LENGUAJES[lenguaje].archivo;
    fuente.value = estado.codigos[lenguaje] ?? LENGUAJES[lenguaje].ejemplo;
    fuente.scrollTop = fuente.scrollLeft = 0;
    numerar();
    guardar();
}

pestanas.forEach((pestana, i) => {
    pestana.addEventListener('click', () => elegir(pestana.dataset.lenguaje));
    // Teclado de pestañas: flechas, Inicio y Fin.
    pestana.addEventListener('keydown', (ev) => {
        const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: pestanas.length - 1 }[ev.key];
        if (destino === undefined) return;
        ev.preventDefault();
        const otra = pestanas[(destino + pestanas.length) % pestanas.length];
        elegir(otra.dataset.lenguaje);
        otra.focus();
    });
});

/* ----------------------------------------------------------------- Editor */

/** Inserta respetando el historial de deshacer (Ctrl+Z). */
function insertar(texto) {
    fuente.focus();
    const hecho = texto === '' ? document.execCommand('delete') : document.execCommand('insertText', false, texto);
    if (!hecho) {
        fuente.setRangeText(texto, fuente.selectionStart, fuente.selectionEnd, 'end');
        fuente.dispatchEvent(new Event('input'));
    }
}

/** Tab y Shift+Tab sobre las líneas seleccionadas. */
function indentar(quitar) {
    const { value, selectionStart: desde, selectionEnd: hasta } = fuente;
    const varias = value.slice(desde, hasta).includes('\n');
    if (!quitar && !varias) {
        const columna = desde - (value.lastIndexOf('\n', desde - 1) + 1);
        insertar(' '.repeat(SANGRIA.length - (columna % SANGRIA.length)));
        return;
    }
    const inicio = desde === 0 ? 0 : value.lastIndexOf('\n', desde - 1) + 1;
    // Una selección que termina justo al empezar una línea no la incluye.
    const tope = hasta > desde && value[hasta - 1] === '\n' ? hasta - 1 : hasta;
    const salto = value.indexOf('\n', tope);
    const fin = salto === -1 ? value.length : salto;
    const bloque = value.slice(inicio, fin);
    const nuevo = bloque.split('\n')
        .map((l) => (quitar ? l.replace(/^(\t| {1,4})/, '') : l && SANGRIA + l))
        .join('\n');
    if (nuevo === bloque) return;
    const primera = nuevo.split('\n')[0].length - bloque.split('\n')[0].length;
    fuente.setSelectionRange(inicio, fin);
    insertar(nuevo);
    if (varias) {
        fuente.setSelectionRange(inicio, inicio + nuevo.length);
    } else {
        const cursor = Math.max(inicio, desde + primera);
        fuente.setSelectionRange(cursor, Math.max(cursor, hasta + primera));
    }
}

/** Enter conserva la sangría y la aumenta después de { ( [ (o ":" en Python). */
function saltoDeLinea() {
    const { value, selectionStart: desde, selectionEnd: hasta } = fuente;
    const antes = value.slice(value.lastIndexOf('\n', desde - 1) + 1, desde);
    const base = desde === 0 ? '' : antes.match(/^[ \t]*/)[0];
    const abre = (estado.lenguaje === 'python' ? /[:([{]\s*$/ : /[([{]\s*$/).test(antes);
    const cierra = abre && /^[)\]}]/.test(value.slice(hasta));
    insertar(`\n${base}${abre ? SANGRIA : ''}${cierra ? `\n${base}` : ''}`);
    if (cierra) {
        const cursor = fuente.selectionStart - base.length - 1;
        fuente.setSelectionRange(cursor, cursor);
    }
    // El cursor debe quedar a la vista tras insertar por programa.
    fuente.blur();
    fuente.focus();
}

let liberarTab = false;     // tras Esc, el siguiente Tab sale del editor
fuente.addEventListener('keydown', (ev) => {
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Escape') {
        liberarTab = true;
    } else if (ev.key === 'Tab') {
        if (liberarTab) return;
        ev.preventDefault();
        indentar(ev.shiftKey);
    } else if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        saltoDeLinea();
    } else if (ev.key !== 'Shift') {
        liberarTab = false;
    }
});
fuente.addEventListener('blur', () => { liberarTab = false; });
fuente.addEventListener('input', () => {
    estado.codigos[estado.lenguaje] = fuente.value;
    numerar();
    guardarPronto();
});
fuente.addEventListener('scroll', () => { numeros.scrollTop = fuente.scrollTop; });
stdin.addEventListener('input', () => {
    estado.stdin = stdin.value;
    guardarPronto();
});
window.addEventListener('pagehide', () => { if (espera) guardar(); });

$('comp-ejemplo').addEventListener('click', () => {
    // Se escribe como una edición más: Ctrl+Z recupera lo anterior.
    fuente.focus();
    fuente.select();
    insertar(LENGUAJES[estado.lenguaje].ejemplo);
    fuente.setSelectionRange(0, 0);
    fuente.scrollTop = fuente.scrollLeft = 0;
    numerar();
});

// Se ejecuta antes que el manejador global de navegacion.js, que hace la copia.
$('comp-copiar').addEventListener('click', (ev) => { ev.currentTarget.dataset.copiar = fuente.value; });

$('comp-descargar').addEventListener('click', () => {
    let nombre = LENGUAJES[estado.lenguaje].archivo;
    // En Java el archivo debe llamarse como la clase pública.
    const clase = estado.lenguaje === 'java' && fuente.value.match(/^\s*public\s+(?:(?:final|abstract)\s+)*(?:class|record|enum|interface)\s+(\w+)/m);
    if (clase) nombre = `${clase[1]}.java`;
    const url = URL.createObjectURL(new Blob([fuente.value], { type: 'application/octet-stream' }));
    const enlace = Object.assign(document.createElement('a'), { href: url, download: nombre });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
});

/* ---------------------------------------------------------------- Consola */

// La salida se pinta por lotes: pintar cada línea por separado congela la página.
let cola = [];
let volcado = 0;
let hayTexto = false;
let enLineaNueva = true;

function volcar() {
    clearTimeout(volcado);
    volcado = 0;
    if (!cola.length) return;
    const abajo = salida.scrollHeight - salida.scrollTop - salida.clientHeight < 40;
    salida.append(...cola.map(({ clase, partes }) => {
        const trozo = document.createElement('span');
        if (clase) trozo.className = clase;
        trozo.textContent = partes.join('');
        return trozo;
    }));
    cola = [];
    if (abajo) salida.scrollTop = salida.scrollHeight;
}
function escribir(texto, clase = '') {
    if (!texto) return;
    const ultimo = cola[cola.length - 1];
    if (ultimo && ultimo.clase === clase) ultimo.partes.push(texto);
    else cola.push({ clase, partes: [texto] });
    hayTexto = true;
    enLineaNueva = texto.endsWith('\n');
    volcado ||= setTimeout(volcar, 50);
}
const cerrarLinea = () => { if (!enLineaNueva) escribir('\n'); };
/** Mensaje de la plataforma, siempre en su propia línea. */
function anotar(texto, clase = 'info') {
    cerrarLinea();
    escribir(`${texto}\n`, clase);
}

function chip(id, texto, clase = '') {
    const nodo = $(id);
    nodo.hidden = !texto;
    nodo.textContent = texto || '';
    nodo.className = clase;
}
function limpiar() {
    cola = [];
    volcar();
    salida.textContent = '';
    hayTexto = false;
    enLineaNueva = true;
    chip('comp-resultado', 'Listo');
    chip('comp-tiempo');
    chip('comp-motor');
}
$('comp-limpiar').addEventListener('click', limpiar);

const SENALES = { 134: 'abortado', 136: 'error aritmético (¿división entre cero?)', 137: 'proceso detenido', 139: 'violación de segmento' };

function resumir({ codigo, tiempo_ms: tiempo, motor }) {
    if (codigo === null) {
        chip('comp-resultado', 'Sin resultado', 'mal');
    } else {
        const detalle = SENALES[codigo] ? ` · ${SENALES[codigo]}` : '';
        chip('comp-resultado', `Código de salida: ${codigo}${detalle}`, codigo === 0 ? 'bien' : 'mal');
    }
    chip('comp-tiempo', Number.isFinite(tiempo) ? `${tiempo} ms` : '');
    chip('comp-motor', motor);
}

/* -------------------------------------------------- JavaScript en Worker */

/** Este código se serializa y corre dentro del Worker: no puede usar nada de fuera. */
function trabajador() {
    const enviar = self.postMessage.bind(self);
    const alRato = self.setTimeout.bind(self);
    const cadaRato = self.setInterval.bind(self);
    const cancelar = self.clearTimeout.bind(self);
    const MAX_TEXTO = 65536;
    const MAX_MENSAJES = 2000;      // un bucle que imprime sin parar no debe congelar la página
    let enviado = 0;
    let mensajes = 0;
    let truncado = false;
    let terminado = false;
    let inicio = 0;

    const emitir = (clase, texto) => {
        if (truncado || terminado) return;
        const parte = texto.slice(0, MAX_TEXTO - enviado);
        enviado += parte.length;
        mensajes += 1;
        if (parte) enviar({ clase, texto: parte });
        if (parte.length < texto.length || mensajes >= MAX_MENSAJES) {
            truncado = true;
            enviar({ truncado: true });
        }
    };

    function formatear(valor, vistos = new Set(), nivel = 0) {
        if (typeof valor === 'string') return nivel ? JSON.stringify(valor) : valor;
        if (typeof valor === 'bigint') return `${valor}n`;
        if (typeof valor === 'function') return `[Function ${valor.name || 'anónima'}]`;
        if (valor === null || typeof valor !== 'object') return String(valor);
        if (valor instanceof Error) return `${valor.name}: ${valor.message}`;
        if (valor instanceof Date || valor instanceof RegExp) return String(valor);
        if (vistos.has(valor)) return '[Circular]';
        if (nivel > 4) return Array.isArray(valor) ? '[Array]' : '[Object]';
        vistos.add(valor);
        const hijo = (v) => formatear(v, vistos, nivel + 1);
        const lista = (elementos) => elementos.slice(0, 100).concat(elementos.length > 100 ? [`… ${elementos.length - 100} más`] : []).join(', ');
        let texto;
        if (Array.isArray(valor) || ArrayBuffer.isView(valor)) {
            texto = `[${lista(Array.from(valor, hijo))}]`;
        } else if (valor instanceof Map) {
            texto = `Map(${valor.size}) {${lista([...valor].map(([k, v]) => `${hijo(k)} => ${hijo(v)}`))}}`;
        } else if (valor instanceof Set) {
            texto = `Set(${valor.size}) {${lista([...valor].map(hijo))}}`;
        } else {
            const clase = valor.constructor && valor.constructor !== Object ? `${valor.constructor.name} ` : '';
            texto = `${clase}{${lista(Object.keys(valor).map((k) => `${k}: ${hijo(valor[k])}`))}}`;
        }
        vistos.delete(valor);
        return texto;
    }

    function terminar(codigo, hasta = performance.now()) {
        if (terminado) return;
        terminado = true;
        enviar({ fin: true, codigo, ms: Math.round(hasta - inicio) });
    }

    class Salida { constructor(codigo) { this.codigo = codigo; } }

    function fallar(error) {
        if (error instanceof Salida) return terminar(error.codigo);
        let texto = error instanceof Error ? `${error.name}: ${error.message}` : `Excepción sin capturar: ${formatear(error)}`;
        // El motor añade dos líneas antes del código del alumno.
        const lugar = /(?:<anonymous>|Function):(\d+):\d+/.exec(error?.stack || '');
        if (lugar && lugar[1] > 2) texto += ` (línea ${lugar[1] - 2})`;
        emitir('err', `${texto}\n`);
        return terminar(1);
    }

    // Temporizadores pendientes: el programa termina cuando ya no queda ninguno.
    const pendientes = new Set();
    const ejecutar = (funcion, argumentos) => {
        try {
            if (typeof funcion === 'function') funcion(...argumentos);
        } catch (error) {
            fallar(error);
        }
    };
    self.setTimeout = (funcion, ms, ...argumentos) => {
        const id = alRato(() => { ejecutar(funcion, argumentos); pendientes.delete(id); }, ms);
        pendientes.add(id);
        return id;
    };
    self.setInterval = (funcion, ms, ...argumentos) => {
        const id = cadaRato(() => ejecutar(funcion, argumentos), ms);
        pendientes.add(id);
        return id;
    };
    // Los dos tipos comparten numeración y cualquiera de las dos funciones cancela ambos.
    self.clearTimeout = self.clearInterval = (id) => { pendientes.delete(id); cancelar(id); };

    const imprimir = (clase) => (...valores) => emitir(clase, `${valores.map((v) => formatear(v)).join(' ')}\n`);
    console.log = console.info = console.debug = console.table = console.dir = console.trace = imprimir('');
    console.warn = imprimir('aviso');
    console.error = imprimir('err');

    // El código del alumno no necesita red ni almacenamiento del sitio.
    const bloqueados = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts',
        'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'postMessage', 'close'];
    for (const nombre of bloqueados) {
        for (let objeto = self; objeto; objeto = Object.getPrototypeOf(objeto)) {
            if (!Object.prototype.hasOwnProperty.call(objeto, nombre)) continue;
            try { Object.defineProperty(objeto, nombre, { value: undefined, writable: false, configurable: false }); } catch { /* fijo en este navegador */ }
        }
    }

    self.addEventListener('unhandledrejection', (ev) => { ev.preventDefault(); fallar(ev.reason); });

    self.onmessage = async ({ data }) => {
        self.onmessage = null;
        const lineas = data.stdin.split(/\r?\n/);
        if (lineas[lineas.length - 1] === '') lineas.pop();
        let siguiente = 0;
        const leer = () => (siguiente < lineas.length ? lineas[siguiente++] : null);

        // Atajos al estilo Node para leer la entrada y escribir sin salto de línea.
        self.readline = leer;
        self.prompt = (mensaje = '') => { emitir('', String(mensaje)); return leer(); };
        self.process = {
            argv: [], env: {},
            stdout: { write: (t) => { emitir('', String(t)); return true; } },
            stderr: { write: (t) => { emitir('err', String(t)); return true; } },
            exit: (codigo = 0) => { terminar(codigo); throw new Salida(codigo); },
        };
        self.require = (modulo) => {
            if (modulo === 'fs' || modulo === 'node:fs') return { readFileSync: () => data.stdin };
            throw new Error(`require('${modulo}') no está disponible en el navegador.`);
        };

        inicio = performance.now();
        try {
            const Asincrona = Object.getPrototypeOf(async () => {}).constructor;
            await new Asincrona(data.codigo)();
            // La breve espera deja que se notifiquen las promesas rechazadas; no cuenta como tiempo.
            const revisar = () => {
                if (pendientes.size) return alRato(revisar, 5);
                const hasta = performance.now();
                return alRato(() => (pendientes.size ? revisar() : terminar(0, hasta)), 30);
            };
            alRato(revisar, 0);
        } catch (error) {
            fallar(error);
        }
    };
}

let urlTrabajador = '';
/** Corre el programa y lo corta a los 3 segundos (bucles infinitos). */
function ejecutarJS(codigo, entrada) {
    // Se crea desde memoria: no necesita red.
    urlTrabajador ||= URL.createObjectURL(new Blob([`(${trabajador})();`], { type: 'text/javascript' }));
    return new Promise((resolver) => {
        const obrero = new Worker(urlTrabajador);
        const inicio = performance.now();
        const acabar = (codigoSalida, ms = Math.round(performance.now() - inicio)) => {
            clearTimeout(limite);
            obrero.terminate();
            resolver({ codigo: codigoSalida, tiempo_ms: ms, motor: 'Tu navegador' });
        };
        const limite = setTimeout(() => {
            anotar(`⏱ Se superó el límite de ${LIMITE_JS_MS / 1000} s. ¿Hay un bucle infinito?`, 'aviso');
            acabar(124);
        }, LIMITE_JS_MS);
        obrero.onmessage = ({ data }) => {
            if (data.fin) acabar(data.codigo, data.ms);
            else if (data.truncado) anotar('… Salida recortada: tu programa imprimió demasiado.', 'aviso');
            else escribir(data.texto, data.clase);
        };
        obrero.onerror = (ev) => {
            ev.preventDefault();
            anotar(ev.message || 'No se pudo ejecutar el programa.', 'err');
            acabar(1);
        };
        obrero.postMessage({ codigo, stdin: entrada });
    });
}

/* --------------------------------------------------------------- Servidor */

async function ejecutarServidor(lenguaje, codigo, entrada) {
    const sinResultado = { codigo: null };
    const control = new AbortController();
    const limite = setTimeout(() => control.abort(), 45000);
    let respuesta;
    let datos;
    try {
        respuesta = await fetch(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lenguaje, codigo, stdin: entrada }),
            signal: control.signal,
        });
        datos = await respuesta.json().catch(() => null);
    } catch {
        anotar(control.signal.aborted
            ? 'El servidor tardó demasiado en responder.'
            : 'Sin conexión con el servidor. Solo JavaScript se puede ejecutar sin conexión.', 'err');
        return sinResultado;
    } finally {
        clearTimeout(limite);
    }
    if (!datos?.ok) {
        anotar(datos?.error || `El servidor respondió con un error (HTTP ${respuesta.status}).`, 'err');
        return sinResultado;
    }

    if (datos.compilacion) anotar(datos.compilacion, 'aviso');
    if (datos.fase === 'compilacion') anotar('✖ Error de compilación:', 'err');
    escribir(datos.stdout);
    if (datos.stderr) {
        cerrarLinea();
        escribir(datos.stderr, 'err');
    }
    if (datos.expirado) {
        anotar(datos.fase === 'compilacion' ? '⏱ La compilación tardó demasiado.'
            : `⏱ Se superó el límite de ${datos.limite_s} s. ¿Hay un bucle infinito o falta un dato en stdin?`, 'aviso');
    }
    if (datos.sin_memoria) anotar('⚠ Programa detenido: usó demasiada memoria.', 'aviso');
    if (datos.truncado) anotar('… Salida recortada: tu programa imprimió demasiado.', 'aviso');
    return { ...datos, motor: datos.motor === 'piston' ? 'Piston (servicio externo)' : 'Servidor local' };
}

/* --------------------------------------------------------------- Ejecutar */

let ocupado = false;
async function ejecutar() {
    if (ocupado) return;
    const { lenguaje } = estado;
    ocupado = true;
    botonEjecutar.disabled = true;
    botonEjecutar.textContent = 'Ejecutando…';
    limpiar();
    chip('comp-resultado', 'Ejecutando…');
    // En pantallas de una columna la consola queda debajo del editor.
    if (window.matchMedia('(max-width: 980px)').matches) {
        salida.closest('section').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    try {
        const resultado = lenguaje === 'javascript'
            ? await ejecutarJS(fuente.value, stdin.value)
            : await ejecutarServidor(lenguaje, fuente.value, stdin.value);
        if (resultado.codigo !== null && !hayTexto) anotar('(el programa terminó sin imprimir nada)');
        volcar();
        resumir(resultado);
    } catch (error) {
        console.error(error);
        anotar('No se pudo ejecutar el programa en este navegador.', 'err');
        resumir({ codigo: null });
    } finally {
        ocupado = false;
        botonEjecutar.disabled = false;
        botonEjecutar.textContent = '▶ Compilar y Ejecutar';
    }
}

botonEjecutar.addEventListener('click', ejecutar);
// Ctrl+Enter (⌘+Enter en Mac) desde el editor, la entrada o cualquier punto de la página.
document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && !ev.isComposing) {
        ev.preventDefault();
        ejecutar();
    }
});

stdin.value = estado.stdin;
elegir(estado.lenguaje);
botonEjecutar.disabled = false;
