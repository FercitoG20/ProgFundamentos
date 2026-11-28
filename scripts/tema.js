// Tema claro/oscuro de todo el proyecto. Se carga en <head> sin defer para pintar sin parpadeo.
// Cualquier botón con [data-cambiar-tema] lo alterna; el cambio se anuncia con el evento "pf:tema".
(() => {
    const LLAVE = 'theme';
    const COLOR_BARRA = { dark: '#030712', light: '#F1F5F9' };
    const raiz = document.documentElement;

    function guardado() {
        try {
            return localStorage.getItem(LLAVE) === 'light' ? 'light' : 'dark';
        } catch {
            return 'dark';
        }
    }

    function pintarBotones() {
        const claro = raiz.dataset.theme === 'light';
        const destino = claro ? 'Modo oscuro' : 'Modo claro';
        document.querySelectorAll('[data-cambiar-tema]').forEach((boton) => {
            const icono = boton.querySelector('i');
            if (icono) icono.className = claro ? 'ri-moon-line' : 'ri-sun-line';
            const texto = boton.querySelector('span');
            if (texto) texto.textContent = destino;
            boton.setAttribute('aria-label', `Cambiar a ${destino.toLowerCase()}`);
            boton.title = destino;
        });
    }

    function aplicar(tema) {
        const cambio = raiz.dataset.theme !== tema;
        raiz.dataset.theme = tema;
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[tema]);
        pintarBotones();
        if (cambio) window.dispatchEvent(new CustomEvent('pf:tema', { detail: tema }));
    }

    aplicar(guardado());
    document.addEventListener('DOMContentLoaded', pintarBotones);
    document.addEventListener('click', (ev) => {
        if (!ev.target.closest('[data-cambiar-tema]')) return;
        const tema = raiz.dataset.theme === 'light' ? 'dark' : 'light';
        try { localStorage.setItem(LLAVE, tema); } catch { /* solo dura esta página */ }
        aplicar(tema);
    });
    window.addEventListener('storage', (ev) => { if (ev.key === LLAVE) aplicar(guardado()); });
    // Safari restaura páginas desde memoria al volver atrás.
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) aplicar(guardado()); });
})();
