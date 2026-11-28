// Utilidades de interfaz. Todo el texto se inserta con textContent.

export function el(etiqueta, atributos = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [clave, valor] of Object.entries(atributos)) {
        if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
        else if (clave === 'class') nodo.className = valor;
        else if (valor !== false && valor != null) nodo.setAttribute(clave, valor === true ? '' : valor);
    }
    nodo.append(...hijos.filter((h) => h != null && h !== false));
    return nodo;
}

const PATRON = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(let|const|var|if|else|for|while|function|return|class|extends|this|super|new|await|async|static)\b|\b(\d+(?:\.\d+)?)\b/g;
const CLASES = ['com', 'cad', 'res', 'num'];

/** Coloreado de sintaxis mínimo. */
export function resaltar(texto) {
    const fragmento = document.createDocumentFragment();
    let ultimo = 0;
    for (const m of texto.matchAll(PATRON)) {
        fragmento.append(texto.slice(ultimo, m.index));
        const grupo = m.slice(1).findIndex((g) => g !== undefined);
        fragmento.append(el('span', { class: `sx-${CLASES[grupo]}` }, m[0]));
        ultimo = m.index + m[0].length;
    }
    fragmento.append(texto.slice(ultimo));
    return fragmento;
}

/** Baraja sin devolver el orden original (si hay al menos dos elementos distintos). */
export function mezclar(lista) {
    const copia = [...lista];
    const distintos = new Set(lista).size > 1;
    do {
        for (let i = copia.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }
    } while (distintos && copia.every((v, i) => v === lista[i]));
    return copia;
}
