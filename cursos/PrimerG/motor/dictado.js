// Convierte código y explicaciones en texto que una voz en español puede dictar.

const OPERADORES = [
    [/!==|!=/g, ' distinto de '],
    [/===|==/g, ' es igual a '],
    [/=>/g, ' flecha '],
    [/>=/g, ' mayor o igual que '],
    [/<=/g, ' menor o igual que '],
    [/&&/g, ' y, '],
    [/\|\|/g, ' o, '],
    [/\+\+/g, ' más más '],
    [/--/g, ' menos menos '],
    [/\+=/g, ' más igual '],
    [/\?\?=/g, ' asigna, si está vacío, '],
    [/\?\?/g, ' o, si no existe, '],
    [/-=/g, ' menos igual '],
    [/\*\*/g, ' doble asterisco '],
];

const SIGNOS = { '.': ' punto ', '#': ' numeral ', '!': ' signo de exclamación ' };
// Fichas que son un solo signo
const SUELTOS = { ';': 'punto y coma', ':': 'dos puntos', '.': 'punto' };
const SUELTOS_EN_CADENA = { '/': 'diagonal', '?': 'signo de interrogación', '-': 'guion', '+': 'signo más', ',': 'coma' };
const COMILLAS = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/;

/** getElementById -> "get Element By Id" */
const separarNombres = (texto) => texto.replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2');
const limpiar = (texto) => texto.replace(/[ \t]+/g, ' ').replace(/\s+([,.:;])/g, '$1').replace(/,(\s*,)+/g, ',')
    .replace(/^[\s,]+|[\s,]+$/g, '');
const operadores = (texto) => OPERADORES.reduce((t, [patron, voz]) => t.replace(patron, voz), texto);

function fragmento(codigo) {
    const base = codigo
        .replace(/^\s*\./, 'punto ')
        .replace(/\/\//g, ' comentario: ')
        .replace(/\//g, ' entre ')
        .replace(/\.\.\./g, ' tres puntos ')
        .replace(/#(?=[A-Za-z_])/g, ' numeral ')
        .replace(/!(?=[A-Za-z_(])/g, ' no ')
        .replace(/ \? /g, ' entonces ')
        .replace(/ : /g, ' si no, ')
        .replace(/([\w)\]])\.(?=[A-Za-z_])/g, '$1 punto ')
        .replace(/___/g, ' espacio en blanco ')
        .replace(/([\w\]])\[/g, '$1 en la posición ')
        .replace(/\[/g, ' lista: ')
        .replace(/\]/g, ', ');
    return separarNombres(operadores(base))
        .replace(/>/g, ' mayor que ')
        .replace(/</g, ' menor que ')
        .replace(/=/g, ' igual a ')
        .replace(/\+/g, ' más ')
        .replace(/-/g, ' menos ')
        .replace(/\*/g, ' por ')
        .replace(/%/g, ' módulo ')
        .replace(/\(\s*\)/g, ' ')
        .replace(/[()]/g, ', ')
        .replace(/\{/g, ' abre llave ')
        .replace(/\}/g, ' cierra llave ')
        .replace(/;/g, ', ');
}

/** Una línea de código; el texto entre comillas se anuncia como tal. */
export function codigoHablado(linea) {
    // hasOwn: "constructor" es una ficha válida y también una propiedad heredada de todo objeto.
    if (Object.hasOwn(SUELTOS, linea)) return SUELTOS[linea];
    return limpiar(linea.split(COMILLAS).map((parte, i) => (i % 2
        ? ` ${cadenaHablada(parte.slice(1, -1))} `
        : fragmento(parte))).join(''));
}

/** Contenido de un texto entre comillas; los que son solo espacio o un signo se nombran. */
function cadenaHablada(texto) {
    if (!texto) return 'comillas vacías';
    const solo = texto.trim();
    if (!solo) return 'un espacio entre comillas';
    if (Object.hasOwn(SUELTOS_EN_CADENA, solo)) return `${SUELTOS_EN_CADENA[solo]} entre comillas`;
    return `${texto.replace(/___/g, 'espacio en blanco').replace(/[.#!]/g, (s) => SIGNOS[s])} entre comillas`;
}

/** Consignas y explicaciones: solo se traducen los operadores y los nombres técnicos. */
export function prosaHablada(texto) {
    const base = texto
        .replace(/___/g, ' espacio en blanco ')
        .replace(/\(\s*\)/g, '')
        .replace(/#(?=[A-Za-z_])/g, 'numeral ')
        .replace(/([a-zA-Z_)\]])\.(?=[a-zA-Z_])/g, '$1 punto ')
        .replace(/\[(\d+)\]/g, ' en la posición $1');
    // En una explicación, && y || se nombran por su signo: "y" u "o" confundirían la frase.
    return limpiar(separarNombres(operadores(base.replace(/&&/g, ' doble ampersand ').replace(/\|\|/g, ' doble barra ')))
        .replace(/ > /g, ' mayor que ')
        .replace(/ < /g, ' menor que ')
        .replace(/ = /g, ' igual a ')
        .replace(/ \+ /g, ' más ')
        .replace(/ - /g, ' menos '));
}
