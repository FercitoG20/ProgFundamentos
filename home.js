document.addEventListener('DOMContentLoaded', () => {

    const handleScroll = () => {
        const winScroll = document.body.scrollTop || document.documentElement.scrollTop;
        const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        const scrolled = (winScroll / height) * 100;
        const progressBar = document.getElementById("scroll-bar");
        if(progressBar) progressBar.style.width = scrolled + "%";
    };
    window.addEventListener('scroll', handleScroll);

    document.querySelectorAll('.scroll-to').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetId = this.getAttribute('href');
            if (targetId === "#") return;
            if(targetId.startsWith("#")) {
                e.preventDefault();
                const targetElement = document.querySelector(targetId);
                if (targetElement) {
                    const offset = 100;
                    const elementPosition = targetElement.getBoundingClientRect().top;
                    const offsetPosition = elementPosition + window.pageYOffset - offset;
                    window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
                }
            }
        });
    });

    const observerOptions = { root: null, rootMargin: '0px', threshold: 0.15 };
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);
    
    const elementsToAnimate = document.querySelectorAll('.anim-on-scroll'); 
    document.querySelectorAll('.course-card.anim-on-scroll').forEach((el, index) => {
        el.style.transitionDelay = `${(index % 3) * 0.1}s`;
    });
    elementsToAnimate.forEach((el) => observer.observe(el));

    const botonesInfo = document.querySelectorAll('.btn-info');
    if (botonesInfo.length > 0) {
        botonesInfo.forEach(boton => {
            boton.addEventListener('click', (event) => {
                const link = boton.dataset.link;
                if (link && !boton.disabled) { 
                    event.preventDefault(); 
                    window.location.href = link; 
                }
            });
        });
    }

});