/**
 * Swipe horizontal táctil para los carruseles de las cards (sombra DOM).
 *
 * - Arrastre 1:1 con el dedo.
 * - Bloqueo de eje: si el gesto es vertical se deja pasar al scroll de la
 *   pagina (el CSS usa `touch-action: pan-y`).
 * - Resistencia en los extremos del carrusel.
 * - Snap suave al soltar: se restituye la transition CSS del track y se
 *   delega el indice final al host (setIndex), que aplica la animacion.
 */

const MIN_DISTANCE = 45;   // px recorridos para contar como swipe
const FAST_DISTANCE = 18;  // px minimos si el gesto fue muy rapido
const FAST_DURATION = 250; // ms por debajo de los cuales el gesto es un flick
const MAX_DURATION = 800;  // ms: por encima el gesto se ignora como scroll
const AXIS_LOCK = 8;       // px antes de decidir el eje del gesto
const EDGE_RESISTANCE = 0.35;

export function enableSwipeGestures({ carousel, track, getIndex, getCount, onGo }) {
    if (!carousel || !track || typeof getIndex !== 'function' || typeof onGo !== 'function') return;

    let active = false;
    let axis = null; // 'x' | 'y' | null
    let dragged = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let startTime = 0;
    let width = 1;
    let startIndex = 0;

    const translate = (percent) => {
        track.style.transform = `translateX(${percent}%)`;
    };

    const snapBack = () => {
        translate(-startIndex * 100);
    };

    const swallowNextClick = () => {
        const swallow = (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
        };
        carousel.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => carousel.removeEventListener('click', swallow, { capture: true }), 350);
    };

    const onPointerDown = (e) => {
        // Solo táctil: en escritorio el click abre la tarjeta.
        if (e.pointerType === 'mouse') return;
        if (typeof e.button === 'number' && e.button !== 0) return;

        const total = getCount();
        if (total < 2) return;

        active = true;
        axis = null;
        dragged = false;
        startX = e.clientX;
        startY = e.clientY;
        lastX = e.clientX;
        startTime = Date.now();
        width = carousel.getBoundingClientRect().width || 1;
        startIndex = getIndex();
        track.style.transition = 'none';
    };

    const onPointerMove = (e) => {
        if (!active) return;

        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        if (axis === null) {
            if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return;
            axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            if (axis === 'x' && typeof carousel.setPointerCapture === 'function') {
                try { carousel.setPointerCapture(e.pointerId); } catch { /* noop */ }
            }
        }
        if (axis !== 'x') return;

        dragged = true;
        lastX = e.clientX;
        if (e.cancelable) e.preventDefault();

        const total = getCount();
        let percent = -startIndex * 100 + (dx / width) * 100;
        if (startIndex === 0 && dx > 0) percent *= EDGE_RESISTANCE;
        if (startIndex === total - 1 && dx < 0) percent *= EDGE_RESISTANCE;
        translate(percent);
    };

    const finish = (e) => {
        if (!active) return;
        active = false;

        // Restituye la transition CSS: a partir de aqui el snap es suave.
        track.style.transition = '';

        if (axis !== 'x' || !dragged) {
            snapBack();
            return;
        }

        const endX = typeof e?.clientX === 'number' ? e.clientX : lastX;
        const dx = endX - startX;
        const dt = Date.now() - startTime;

        const total = getCount();
        const flicked = dt <= FAST_DURATION && Math.abs(dx) >= FAST_DISTANCE;
        const swept = Math.abs(dx) >= MIN_DISTANCE;

        let target = startIndex;
        if ((swept || flicked) && dt <= MAX_DURATION) {
            if (dx < 0) target = Math.min(total - 1, startIndex + 1);
            else target = Math.max(0, startIndex - 1);
        }

        if (target === startIndex) {
            snapBack();
        } else {
            onGo(target);
        }

        if (dragged) swallowNextClick();
    };

    carousel.addEventListener('pointerdown', onPointerDown);
    carousel.addEventListener('pointermove', onPointerMove, { passive: false });
    carousel.addEventListener('pointerup', finish);
    carousel.addEventListener('pointercancel', finish);
}
