document.querySelectorAll('.accordion-header').forEach((header) => {
    const alternar = () => {
        const content = header.nextElementSibling;
        const icon = header.querySelector('.accordion-icon');
        const abrir = header.getAttribute('aria-expanded') !== 'true';
        header.setAttribute('aria-expanded', String(abrir));
        content.style.maxHeight = abrir ? `${content.scrollHeight}px` : '0px';
        content.style.visibility = abrir ? 'visible' : 'hidden';
        icon.style.transform = abrir ? 'rotate(45deg)' : 'rotate(0deg)';
    };
    header.addEventListener('click', alternar);
    header.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        ev.preventDefault();
        alternar();
    });
});
