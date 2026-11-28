// Menú desplegable del encabezado (móvil y ventanas angostas).
(() => {
    const boton = document.getElementById('mobile-menu-btn');
    const menu = document.getElementById('nav-menu');
    if (!boton || !menu) return;

    function alternar(abierto) {
        menu.classList.toggle('active', abierto);
        boton.setAttribute('aria-expanded', String(abierto));
        boton.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
        boton.querySelector('i').className = abierto ? 'ri-close-line' : 'ri-menu-line';
    }

    boton.addEventListener('click', () => alternar(!menu.classList.contains('active')));
    document.addEventListener('click', (ev) => {
        if (ev.target.closest('a') || !ev.target.closest('.navbar')) alternar(false);
    });
    document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && menu.classList.contains('active')) {
            alternar(false);
            boton.focus();
        }
    });
})();

// Copia el @username y el #PF-XXXX. El portapapeles moderno solo existe en HTTPS o localhost.
document.addEventListener('click', async (ev) => {
    const boton = ev.target.closest('[data-copiar]');
    if (!boton) return;
    const texto = boton.dataset.copiar;
    let copiado = false;
    try {
        await navigator.clipboard.writeText(texto);
        copiado = true;
    } catch {
        const caja = document.createElement('textarea');
        caja.value = texto;
        caja.readOnly = true;
        caja.style.cssText = 'position:fixed;opacity:0';
        // Dentro de un diálogo modal la caja debe vivir en él para poder seleccionarse.
        (boton.closest('dialog') || document.body).append(caja);
        caja.select();
        caja.setSelectionRange(0, texto.length);
        copiado = document.execCommand('copy');
        caja.remove();
    }
    if (!copiado) return;
    const icono = boton.querySelector('i');
    boton.classList.add('copiado');
    if (icono) icono.className = 'ri-check-line';
    setTimeout(() => {
        boton.classList.remove('copiado');
        if (icono) icono.className = 'ri-file-copy-line';
    }, 1600);
});
