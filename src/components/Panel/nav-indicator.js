/**
 * Indicador gris deslizante para .mobile-top-nav y .mobile-bottom-nav.
 * No toca la lógica de tabs: observa qué botón tiene la clase "active" y mueve la pastilla hasta él.
 */
export function initNavIndicator() {
    const navs = document.querySelectorAll('.mobile-top-nav, .mobile-bottom-nav');

    navs.forEach((nav) => {
        if (nav.dataset.indReady) return;
        nav.dataset.indReady = '1';

        const ind = document.createElement('span');
        ind.className = 'nav-ind';
        ind.setAttribute('aria-hidden', 'true');
        nav.prepend(ind);

        const items = () => [...nav.querySelectorAll('.mobile-top-item, .mobile-bottom-item')];

        let placed = false; // ¿la pastilla ya tiene una posición válida en este nav?

        function place() {
            const sel = items().find((el) => el.classList.contains('active') && el.offsetWidth > 0);
            if (!sel) {
                // Este nav no tiene botón activo: ocultar y olvidar la posición
                ind.style.opacity = '0';
                placed = false;
                return;
            }
            const set = () => {
                ind.style.setProperty('--x', sel.offsetLeft + 'px');
                ind.style.setProperty('--w', sel.offsetWidth + 'px');
                ind.style.setProperty('--y', sel.offsetTop + 'px');
                ind.style.setProperty('--h', sel.offsetHeight + 'px');
            };
            if (!placed) {
                // Primera vez (o vuelve de estar oculta): aparecer YA en su lugar, sin deslizar desde la esquina
                ind.style.transition = 'none';
                set();
                void ind.offsetWidth;          // fuerza el reflow para que no se anime
                ind.style.transition = '';
                placed = true;
            } else {
                set();
            }
            ind.style.opacity = '1';
        }

        // Re-ubicar cuando cambia "active" / display de un botón, o las columnas del nav
        const mo = new MutationObserver(place);
        items().forEach((el) => mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'] }));
        mo.observe(nav, { attributes: true, attributeFilter: ['class'] });

        if (window.ResizeObserver) new ResizeObserver(place).observe(nav);
        window.addEventListener('resize', place);

        place();
        // Sin animación en la primera ubicación; después sí
        requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.add('ready')));
    });
}