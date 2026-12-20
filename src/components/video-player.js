// UI de reproducción de video para las tarjetas públicas (Noticias/Eventos).
// Los iconos salen de morphicons: se renderizan con los paths de Lucide y el
// botón principal MORFEA entre play y pause al reproducir/pausar.
// Se inyecta el <style> dentro del shadow root del <card-item>, por eso no
// puede vivir en panel.css (el CSS de la pagina no cruza el shadow boundary).

import { createMorph, canonicalD } from 'morphicons/dom';
import {
    Play, Pause, RotateCcw, RotateCw,
    Volume2, VolumeX, Maximize, Minimize,
} from 'lucide';

// Presets de morphicons: smooth (ζ=1.00, sin overshoot) es el de la web,
// snappy tiene un rebote sutil y bouncy es el más jugoso.
const VOL_SPRING = 'snappy';

// Auto-ocultado de los controles de reproducción.
// En false los controles nunca se ocultan solos, ni por inactividad ni al
// sacar el puntero. El toggle manual (tocar el video) sigue funcionando
// en los dos casos.
const AUTO_HIDE_CONTROLS = true;

const PLAYER_CSS = `
/* ═══ Anclaje ══════════════════════════════════════════════════════════
   La slide debe ser el bloque contenedor: si no, el inset:0 de la capa se
   resuelve contra .media-carousel y la UI se dibuja sobre TODAS las slides
   (incluidas las que son imagen). */
.media-slide { position: relative; }

/* ═══ Capa overlay ═══════════════════════════════════════════════════ */
.vp-layer {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
    color: #fff;
    font-family: 'Nunito', system-ui, sans-serif;
}

/* ═══ Controles centrales: [-10] [play/pause] [+10] ═════════════════════
   Posicionados en el 50% exacto (no en el espacio libre que deja la barra
   inferior): asi quedan a la misma altura que los .media-nav, que tambien
   se centran con top:50% + translateY(-50%). */
.vp-center {
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    transform: translateY(-50%);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.1rem;
    pointer-events: none;
}

.vp-btn {
    position: relative;
    pointer-events: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 3rem;
    height: 3rem;
    padding: 0;
    color: #fff;
    background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0) 60%),
        rgba(18, 18, 20, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 50%;
    cursor: pointer;
    /* El blur va en el MISMO elemento que se desvanece, nunca en un ancestro:
       ver la nota de "backdrop root" arriba de las reglas .vp-idle. */
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
    /* Sin el doble-tap-zoom ni el delay de 300ms del toque en movil. */
    touch-action: manipulation;
    transition:
        transform 0.18s ease,
        background-color 0.18s ease,
        opacity 0.25s ease;
    will-change: transform;
}

.vp-btn:hover { background-color: rgba(18, 18, 20, 0.78); transform: scale(1.08); }
.vp-btn:active { transform: scale(0.94); }

/* El botón de play/pause es el más grande y lleva anillo claro + glow. */
.vp-btn-main {
    width: 4rem;
    height: 4rem;
    border-color: rgb(255 255 255 / 23%);
}

.vp-btn-main:hover { background: rgba(255, 255, 255, 0.24); }

/* Envuelve a cada <svg> para que linea-height no los descentre. */
.vp-ico {
    display: block;
    line-height: 0;
    pointer-events: none;
}

/* El "10" va en el centro del círculo que dibuja el arco. El centro de la
   circunferencia de rotate-ccw/cw en la grilla de 24 es (12,12), o sea el
   centro del svg: alcanza con centrarlo en el botón. */
.vp-num {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    font-size: 0.7rem;
    font-weight: 800;
    line-height: 1;
    pointer-events: none;
}

/* ═══ Barra inferior ══════════════════════════════════════════════════ */
.vp-bottom {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 2rem 1rem 0.85rem;
}

/* El degradado va en un hijo propio y NO en el background de .vp-bottom: un
   ancestro con opacity < 1 crea un "backdrop root" y corta el backdrop-filter
   de sus descendientes (ver nota de las reglas .vp-idle). */
.vp-scrim {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
        to top,
        rgba(0, 0, 0, 0.78),
        rgba(0, 0, 0, 0.34) 45%,
        transparent
    );
    border-radius: 20px;
    transition: opacity 0.25s ease;
}

/* El contenido va por encima del degradado. */
.vp-bottom > *:not(.vp-scrim) { position: relative; z-index: 1; }

.vp-time {
    min-width: 2.3rem;
    font-size: 0.75rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    text-align: center;
    opacity: 0.95;
    transition: opacity 0.25s ease;
}

/* ═══ Progreso ═════════════════════════════════════════════════════════ */
.vp-track {
    position: relative;
    flex: 1;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.28);
    cursor: pointer;
    touch-action: none;
}

.vp-track:hover { height: 6px; }

.vp-track { transition: opacity 0.25s ease; }

.vp-fill {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 0;
    background: #fff;
    border-radius: 999px;
}

.vp-thumb {
    position: absolute;
    top: 50%;
    left: 0;
    width: 12px;
    height: 12px;
    margin-left: -6px;
    transform: translateY(-50%);
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
    transition: transform 0.15s ease;
}

.vp-track:hover .vp-thumb { transform: translateY(-50%) scale(1.25); }

/* ═══ Píldora de herramientas: parlante + pantalla completa ═════════════ */
.vp-tools {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.2rem;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 999px;
    /* Mismo criterio que .vp-btn: el blur va en el elemento que se desvanece. */
    background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0) 60%),
        rgba(18, 18, 20, 0.45);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
    transition:
        opacity 0.25s ease,
        background-color 0.18s ease;
}

.vp-tool {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    color: #fff;
    background: transparent;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    touch-action: manipulation;
}

.vp-tool:hover { background: rgba(255, 255, 255, 0.16); }

/* ═══ Volumen: parlante + barra (solo en escritorio) ════════════════════
   El <input type="range"> nativo queda invisible encima (mantiene arrastre,
   teclado y a11y) y tanto el relleno como el thumb se dibujan desde la misma
   variable --vp-vol. Antes el thumb era el nativo (saltaba de un frame) y el
   relleno interpolaba 300ms: iban desfasados y se veía el glitch. Ahora los
   dos comparten easing, entonces se mueven como una sola pieza.

   Geometria (W = ancho de la pista, t = 12px del thumb):
     relleno -> left/right 0, scaleX(v) -> ocupa 0..Wv, sin huecos
     thumb   -> left clamp(vW - t/2, 0, W - t) -> centrado en el borde
                del relleno, salvo en el ultimo t/2 del recorrido
   El relleno va de punta a punta a proposito: con inset de t/2 en ambos
   extremos (que es lo que hace un range nativo) queda un tramo vacio
   permanente al 100% de volumen, que se lee como un bug. */
.vp-vol {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    /* Sin padding: el de la izquierda corria el parlante 0.55rem mas lejos del
       borde que el boton de pantalla completa, que solo tiene el padding de
       .vp-tools. La separacion con la barra la da el gap de arriba, y entre la
       barra y el boton de agrandar, el gap de .vp-tools. */
}

.vp-vol-track {
    position: relative;
    display: flex;
    align-items: center;
    width: 5rem;
    height: 14px;
}

/* La pista vacia. */
.vp-vol-track::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 5px;
    transform: translateY(-50%);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.32);
}

/* La posicion NO se anima con transition de CSS: la lleva el rAF del
   reproductor (ver volFollow). El input dispara eventos a la frecuencia del
   puntero, en rafagas cuando el mouse va rapido, y una transition se
   reinicia en cada evento: al reiniciarse siempre desde un ease-out, el
   relleno queda persiguiendo con un retraso pastoso. El rAF aproxima el
   valor de forma continua e independiente de la frecuencia de eventos, asi
   que se ve igual a 30, 60 o 144 fps. */
.vp-vol-fill {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 5px;
    margin-top: -2.5px;
    border-radius: 999px;
    background: #fff;
    transform: scaleX(var(--vp-vol, 1));
    transform-origin: left center;
}

.vp-vol-thumb {
    position: absolute;
    top: 50%;
    left: clamp(0px, calc(var(--vp-vol, 1) * 100% - 6px), calc(100% - 12px));
    width: 12px;
    height: 12px;
    margin-top: -6px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    pointer-events: none;
    /* Aqui si queda una transition, pero solo para el escalado del hover. */
    transition: transform 0.28s cubic-bezier(0.33, 0, 0.15, 1);
}

.vp-vol-track:hover .vp-vol-thumb { transform: scale(1.22); }

.vp-vol-track.dragging .vp-vol-thumb {
    transform: scale(1.4);
    transition-duration: 0.12s;
}

/* El input solo aporta interaccion: su thumb y su pista son invisibles. */
.vp-vol-slider {
    position: relative;
    width: 100%;
    height: 14px;
    margin: 0;
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    outline: none;
    cursor: pointer;
    touch-action: manipulation;
}

.vp-vol-slider::-webkit-slider-runnable-track {
    height: 14px;
    background: transparent;
    border: none;
}

.vp-vol-slider::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    width: 12px;
    height: 12px;
    background: transparent;
    border: none;
}

.vp-vol-slider::-moz-range-track {
    height: 14px;
    background: transparent;
    border: none;
}

.vp-vol-slider::-moz-range-progress {
    height: 14px;
    background: transparent;
}

.vp-vol-slider::-moz-range-thumb {
    width: 12px;
    height: 12px;
    background: transparent;
    border: none;
}

.vp-vol-track:focus-within .vp-vol-thumb {
    box-shadow:
        0 1px 4px rgba(0, 0, 0, 0.45),
        0 0 0 3px rgba(255, 255, 255, 0.28);
}

/* En movil la barra no entra: queda solo el svg del parlante. */
@media (max-width: 768px) {
    .vp-vol-track { display: none; }
}

/* ═══ Auto-ocultado de los controles ═══════════════════════════════════
   NOTA — por que el blur "aparecia tarde":

   backdrop-filter muestrea lo pintado DETRAS del elemento, pero no de todo:
   se detiene en el primer ancestro que forme un "backdrop root", y un
   ancestro con opacity < 1 lo forma. Con .vp-center / .vp-bottom animando
   opacity 0->1, mientrasDuraba el fundido la raiz estaba recortada, asi que
   los .vp-btn de abajo solo veian el degradado de la barra: se veian planos.
   Al terminar el fundido (opacity == 1) el backdrop root desaparecia, el
   filtro recuperaba el video de fondo y ahi si aparecia el cristal. Por eso
   el blur no aparecia "un frame tarde" sino a los ~0.25s, justo cuando
   terminaba la transicion.

   Solucion: que el fundido NUNCA toque un ancestro de un elemento con
   backdrop-filter. Se desvanecen las hojas (cada .vp-btn, .vp-tools, y los
   hijos sin blur de la barra) y .vp-center / .vp-bottom quedan en opacity 1.
   El degradado tambien va en un hijo (.vp-scrim) por el mismo motivo. */
.vp-idle .vp-btn,
.vp-idle .vp-time,
.vp-idle .vp-track,
.vp-idle .vp-scrim,
.vp-idle .vp-tools {
    opacity: 0;
}

.vp-idle .media-nav,
.vp-idle .media-dots {
    opacity: 0;
    pointer-events: none;
}

.media-nav,
.media-dots {
    transition: opacity 0.25s ease;
}

/* En movil solo desaparece la UI de reproduccion: las flechas del carrusel
   (y los dots) se quedan, asi se puede seguir navigate entre imagenes. */
@media (max-width: 768px) {
    .vp-idle .media-nav,
    .vp-idle .media-dots {
        opacity: 1;
        pointer-events: auto;
    }
}
`;

// Paths de Lucide normalizados por morphicons (IconNode -> un solo "d").
const D = {
    play: canonicalD(Play),
    pause: canonicalD(Pause),
    back10: canonicalD(RotateCcw),
    fwd10: canonicalD(RotateCw),
    volume: canonicalD(Volume2),
    full: canonicalD(Maximize),
    shrink: canonicalD(Minimize),
};

function ico(name, cls, size) {
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
        aria-hidden="true"><path d="${D[name]}"></path></svg>`;
}

function fmt(sec) {
    const s = Number.isFinite(sec) && sec > 0 ? sec : 0;
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
}

/**
 * Monta la UI de reproducción sobre un <video> dentro de un slide.
 * @param {HTMLElement} slide contenedor del video (dentro del shadow root)
 * @param {HTMLVideoElement} video
 */
export function mountVideoPlayerUI(slide, video) {
    if (!slide || !video || slide.hasAttribute('data-vp')) return;
    slide.setAttribute('data-vp', 'true');

    // Un solo <style> por shadow root.
    const root = slide.getRootNode ? slide.getRootNode() : document;
    if (root && !root.__vpStyle) {
        const style = document.createElement('style');
        style.textContent = PLAYER_CSS;
        (root.head || root).appendChild(style);
        root.__vpStyle = true;
    }

    const layer = document.createElement('div');
    layer.className = 'vp-layer';
    layer.innerHTML = `
        <div class="vp-center">
            <button type="button" class="vp-btn" data-vp-act="back10" aria-label="Retroceder 10 segundos">
                <span class="vp-ico">${ico('back10', 'vp-arc', 34)}</span><span class="vp-num">10</span>
            </button>
            <button type="button" class="vp-btn vp-btn-main" data-vp-act="toggle" data-state="paused"
                aria-label="Reproducir">
                ${ico('play', 'vp-ico vp-morph', 34)}
            </button>
            <button type="button" class="vp-btn" data-vp-act="fwd10" aria-label="Adelantar 10 segundos">
                <span class="vp-ico">${ico('fwd10', 'vp-arc', 34)}</span><span class="vp-num">10</span>
            </button>
        </div>
        <div class="vp-bottom">
            <div class="vp-scrim"></div>
            <span class="vp-time vp-cur">0:00</span>
            <div class="vp-track" data-vp-track role="slider" aria-label="Progreso" tabindex="0"
                 aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <div class="vp-fill"></div>
                <div class="vp-thumb"></div>
            </div>
            <span class="vp-time vp-dur">0:00</span>
            <div class="vp-tools">
                <div class="vp-vol">
                    <button type="button" class="vp-tool" data-vp-act="mute" aria-label="Silenciar">
                        <span class="vp-ico">${ico('volume', 'vp-ico-vol', 24)}</span>
                    </button>
                    <div class="vp-vol-track">
                        <span class="vp-vol-fill"></span>
                        <input class="vp-vol-slider" type="range" min="0" max="1" step="0.05" value="1" aria-label="Volumen">
                        <span class="vp-vol-thumb"></span>
                    </div>
                </div>
                <button type="button" class="vp-tool" data-vp-act="full" aria-label="Pantalla completa">
                    <span class="vp-ico vp-ico-full">${ico('full', '', 24)}</span>
                    <span class="vp-ico vp-ico-shrink" style="display:none">${ico('shrink', '', 24)}</span>
                </button>
            </div>
        </div>`;
    slide.appendChild(layer);

    const mainBtn = layer.querySelector('[data-vp-act="toggle"]');
    const muteBtn = layer.querySelector('[data-vp-act="mute"]');
    const fullBtn = layer.querySelector('[data-vp-act="full"]');
    const track = layer.querySelector('[data-vp-track]');
    const fill = layer.querySelector('.vp-fill');
    const thumb = layer.querySelector('.vp-thumb');
    const curEl = layer.querySelector('.vp-cur');
    const durEl = layer.querySelector('.vp-dur');
    const volSlider = layer.querySelector('.vp-vol-slider');
    const volTrack = layer.querySelector('.vp-vol-track');

    // Morphicons: el botón principal es un solo <path> que muta play <-> pause.
    const MORPH_OPTS = { reducedMotion: 'user' };
    const mainPath = mainBtn.querySelector('path');
    const mainMorph = createMorph(mainPath, Play, MORPH_OPTS);
    // El parlante tambien morfea: un solo <path> Volume2 <-> VolumeX.
    const volMorph = createMorph(muteBtn.querySelector('path'), Volume2, MORPH_OPTS);
    // Los arcos ±10s tambien salen de morphicons (mismo render que el resto).
    createMorph(layer.querySelector('[data-vp-act="back10"] path'), RotateCcw, MORPH_OPTS);
    createMorph(layer.querySelector('[data-vp-act="fwd10"] path'), RotateCw, MORPH_OPTS);

    // La clase de idle va en el carrusel: asi tambien alcanza a las flechas
    // prev/next y a los dots, que son hermanos del track y no del slide.
    const carousel = (() => {
        let el = slide.parentElement;
        while (el && el.classList && !el.classList.contains('media-carousel')) el = el.parentElement;
        return el || slide;
    })();

    const IDLE_MS = 4000;
    let idleTimer = 0;

    // Estado de idle en el instante del toque. Se registra en pointerdown con
    // fase capture porque el poke del carrusel (fase bubble) los muestra antes
    // de que llegue el click: sin esto, un toque en un boton waking up no
    // distinguiria "despertar la UI" de "apretar el boton".
    let idleAtPress = false;
    carousel.addEventListener('pointerdown', () => {
        idleAtPress = carousel.classList.contains('vp-idle');
    }, true);

    // Sacar el puntero de la UI las oculta al toque (fade suave del CSS).
    const hideNow = () => {
        if (idleTimer) { clearTimeout(idleTimer); idleTimer = 0; }
        carousel.classList.add('vp-idle');
    };

    const poke = () => {
        carousel.classList.remove('vp-idle');
        if (idleTimer) clearTimeout(idleTimer);
        // Si esta pausado los controles se quedan: hay que poder apretar play.
        if (!AUTO_HIDE_CONTROLS || video.paused) return;
        idleTimer = setTimeout(() => carousel.classList.add('vp-idle'), IDLE_MS);
    };

    // Un toque sobre el video (o sobre la barra) no pausa: muestra u oculta
    // los controles. El play/pause queda unicamente en el boton central.
    const toggleControls = () => {
        if (idleAtPress) poke(); else hideNow();
        idleAtPress = false;
    };

    const syncState = () => {
        const playing = !video.paused && !video.ended;
        mainBtn.dataset.state = playing ? 'playing' : 'paused';
        mainBtn.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
        mainMorph.morphTo(playing ? Pause : Play, 'snappy');
        poke();
    };

    const syncProgress = () => {
        const dur = video.duration;
        const pct = Number.isFinite(dur) && dur > 0 ? (video.currentTime / dur) * 100 : 0;
        const p = Math.max(0, Math.min(100, pct));
        fill.style.width = `${p}%`;
        thumb.style.left = `${p}%`;
        curEl.textContent = fmt(video.currentTime);
        durEl.textContent = fmt(dur);
        track.setAttribute('aria-valuenow', String(Math.round(p)));
        track.setAttribute('aria-valuetext', `${fmt(video.currentTime)} de ${fmt(dur)}`);
    };

    const toggle = () => {
        if (video.paused) {
            const p = video.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } else {
            video.pause();
        }
    };

    layer.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('[data-vp-act]') : null;
        if (!btn) {
            // Toque en la barra (no en un boton): mismo toggle que el video,
            // pero SOLO en la zona inerte. La barra de volumen y la de
            // progreso viven dentro de .vp-bottom, asi que sin esta exclusion
            // tocar el volumen contaba como toque inerte y apagaba la UI.
            const onControl = e.target.closest
                && e.target.closest('.vp-track, .vp-vol, .vp-tools');
            const onBar = e.target.closest && e.target.closest('.vp-bottom');
            if (onBar && !onControl) {
                e.stopPropagation();
                toggleControls();
            }
            return;
        }
        e.stopPropagation();
        // Si los controles estaban ocultos, este toque solo los revela: si no,
        // el usuario no ve a que boton apreto y mutaria sin querer.
        if (idleAtPress) {
            poke();
            idleAtPress = false;
            return;
        }
        const act = btn.getAttribute('data-vp-act');
        if (act === 'toggle') toggle();
        else if (act === 'back10') video.currentTime = Math.max(0, video.currentTime - 10);
        else if (act === 'fwd10') {
            const dur = Number.isFinite(video.duration) ? video.duration : Infinity;
            video.currentTime = Math.min(dur, video.currentTime + 10);
        } else if (act === 'mute') {
            video.muted = !video.muted;
        } else if (act === 'full') {
            const doc = slide.ownerDocument || document;
            if (doc.fullscreenElement || doc.webkitFullscreenElement) {
                (doc.exitFullscreen || doc.webkitExitFullscreen || function () {}).call(doc);
            } else if (slide.requestFullscreen) {
                slide.requestFullscreen().catch(() => {});
            } else if (slide.webkitRequestFullscreen) {
                slide.webkitRequestFullscreen();
            } else if (typeof video.webkitEnterFullscreen === 'function') {
                // iOS Safari no expone requestFullscreen en elementos: la
                // pantalla completa nativa solo existe a nivel del <video>.
                video.webkitEnterFullscreen();
            } else if (video.requestFullscreen) {
                video.requestFullscreen().catch(() => {});
            }
        }
        syncState();
    });

    // Barra de progreso: click y arrastre.
    const seekFromEvent = (e) => {
        const dur = video.duration;
        if (!Number.isFinite(dur) || dur <= 0) return;
        const r = track.getBoundingClientRect();
        if (r.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        video.currentTime = ratio * dur;
        syncProgress();
    };
    let dragging = false;
    track.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        // Con la UI oculta el toque solo la despierta: no hace seek a ciegas.
        if (idleAtPress) return;
        dragging = true;
        track.setPointerCapture(e.pointerId);
        seekFromEvent(e);
    });
    track.addEventListener('pointermove', (e) => { if (dragging) seekFromEvent(e); });
    const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        try { track.releasePointerCapture(e.pointerId); } catch (err) {}
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);

    // Volumen: el boton parlante morfea (Volume2 <-> VolumeX) y la barra solo
    // existe en escritorio.

    // Posicion de la barra, suavizada por frame en vez de por transition CSS.
    // El input dispara eventos a la frecuencia del puntero y en rafagas cuando
    // el mouse va rapido. Una transition se reinicia en CADA evento, y como
    // siempre parte de un ease-out, el relleno persigue al puntero con un
    // retraso que se ve tosco. Aproximar el valor con un rAF es continuo e
    // independiente de cuantos eventos lleguen, asi que se ve igual a 30, 60 o
    // 144 fps, y cubre igual el clic, el arrastre y el mute/desmute.
    const VOL_TAU = 55;      // ms: tiempo caracteristico del seguimiento
    const VOL_EPS = 0.0015;  // por debajo de esto ya se considera arrived
    let volShown = 0;        // valor que se ve (persigue al objetivo)
    let volTarget = 0;       // valor real del input
    let volRaf = 0;
    let volLast = 0;

    const paintVol = (v) => {
        volTrack.style.setProperty('--vp-vol', String(v));
    };

    const volTick = (now) => {
        const dt = volLast ? now - volLast : 16;
        volLast = now;
        // k en funcion del tiempo, no del frame: mismofeel a cualquier Hz.
        const k = 1 - Math.exp(-dt / VOL_TAU);
        const diff = volTarget - volShown;
        if (Math.abs(diff) < VOL_EPS) {
            volShown = volTarget;
            paintVol(volShown);
            volRaf = 0;
            volLast = 0;
            return;
        }
        volShown += diff * k;
        paintVol(volShown);
        volRaf = requestAnimationFrame(volTick);
    };

    // Actualiza el destino y arranca el rAF si no estaba corriendo.
    const volFollow = (v) => {
        const n = Number(v);
        volTarget = Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
        if (!volRaf) {
            volLast = 0;
            volRaf = requestAnimationFrame(volTick);
        }
    };

    // Arranca en el valor real: sin animacion en el montage.
    volShown = video.volume;
    volTarget = video.volume;
    paintVol(volShown);

    volSlider.addEventListener('input', () => {
        const v = Number(volSlider.value);
        video.volume = Number.isFinite(v) ? v : 1;
        if (video.volume > 0 && video.muted) video.muted = false;
        syncVolume();
    });

    // La clase .dragging solo agranda el thumb (y acorta su transition de
    // escala); la posicion ya la lleva el rAF. Si se pierde el puntero fuera
    // del track, el pointerup llega igual a la capa, que es donde se limpia.
    const setVolDrag = (on) => volTrack.classList.toggle('dragging', on);
    volTrack.addEventListener('pointerdown', () => setVolDrag(true));
    volTrack.addEventListener('pointerup', () => setVolDrag(false));
    volTrack.addEventListener('pointercancel', () => setVolDrag(false));
    // Si se suelta fuera del track, el puntero puede escaparse: se limpia en
    // la capa, que siempre recibe el evento.
    layer.addEventListener('pointerup', () => setVolDrag(false));
    layer.addEventListener('pointercancel', () => setVolDrag(false));

    let wasOff = null;
    function syncVolume() {
        const off = video.muted || video.volume === 0;
        muteBtn.setAttribute('aria-label', off ? 'Activar sonido' : 'Silenciar');
        // Mutear no esconde la barra: el relleno se contrae al 0. Al desmutear
        // vuelve a la posicion real, porque video.volume nunca se toco.
        volSlider.value = String(off ? 0 : video.volume);
        volFollow(off ? 0 : video.volume);
        // volumechange dispara seguido: solo morfeamos si el destino cambio,
        // si no cada evento reinicia la animacion desde el mismo estado.
        if (off === wasOff) return;
        wasOff = off;
        volMorph.morphTo(off ? VolumeX : Volume2, VOL_SPRING);
    }

    // Tocar el video NO pausa: muestra u oculta los controles.
    video.addEventListener('click', toggleControls);

    video.addEventListener('play', syncState);
    video.addEventListener('pause', syncState);
    video.addEventListener('ended', syncState);
    video.addEventListener('timeupdate', syncProgress);
    video.addEventListener('loadedmetadata', syncProgress);
    video.addEventListener('durationchange', syncProgress);
    video.addEventListener('volumechange', syncVolume);

    // Los controles se ocultan solos mientras suena. El puntero sobre la UI
    // los reinicia; al salir de la UI se ocultan al toque.
    ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
        carousel.addEventListener(ev, poke, { passive: true });
    });
    // Auto-ocultado por inactividad / al salir el puntero. Con
    // AUTO_HIDE_CONTROLS en false los controles quedan siempre a la vista.
    if (AUTO_HIDE_CONTROLS) {
        carousel.addEventListener('pointerleave', hideNow);
        carousel.addEventListener('pointercancel', hideNow);
    }

    const doc = slide.ownerDocument || document;
    const onFsChange = () => {
        // webkitDisplayingFullscreen cubre el fullscreen nativo de iOS, donde
        // document.fullscreenElement sigue en null.
        const on = !!(doc.fullscreenElement || doc.webkitFullscreenElement
            || video.webkitDisplayingFullscreen);
        fullBtn.querySelector('.vp-ico-full').style.display = on ? 'none' : '';
        fullBtn.querySelector('.vp-ico-shrink').style.display = on ? '' : 'none';
        fullBtn.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa');
    };
    doc.addEventListener('fullscreenchange', onFsChange);
    doc.addEventListener('webkitfullscreenchange', onFsChange);
    // Pantalla completa nativa de iOS (webkitEnterFullscreen): no dispara
    // fullscreenchange, asi que hay que escuchar estos dos a mano.
    video.addEventListener('webkitbeginfullscreen', onFsChange);
    video.addEventListener('webkitendfullscreen', onFsChange);

    // Teclado.
    video.setAttribute('tabindex', '0');
    slide.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); syncState(); }
        else if (e.key === 'ArrowRight') { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 5); }
        else if (e.key === 'ArrowLeft') { video.currentTime = Math.max(0, video.currentTime - 5); }
        else if (e.key === 'm') { video.muted = !video.muted; }
        else if (e.key === 'f') { fullBtn.click(); }
    });

    video.removeAttribute('controls');
    syncVolume();
    syncState();
    syncProgress();
}
