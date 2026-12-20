/**
 * useModalDrag
 *
 * "Arrastrar para cerrar" del ModalHost. Vive fuera del host (que ya roza las
 * 2500 líneas) y es portable.
 *
 * OBJETIVO (lo que pide el producto, estilo hoja de iOS / post de Instagram):
 *   - TODO el modal es zona de arrastre.
 *   - TODO scrollea.
 *   - Cuando hay scroll bajo el dedo, MANDA el scroll... salvo que el gesto sea
 *     diagonal (o un tirón hacia abajo con el scroll ya arriba del todo), en cuyo
 *     caso cierra.
 *
 * POR QUÉ NO Draggable ni touch-action estático:
 *   - Draggable estampa `touch-action:none` en todo el subárbol → mata el scroll
 *     nativo. No hay forma limpia de exceptuar hijos.
 *   - `touch-action:pan-y` deja scrollear vertical pero entonces NO podemos
 *     cerrar con un tirón vertical (el navegador se queda el gesto y preventDefault
 *     se ignora). Es estático: no distingue "este vertical es scroll" de "este
 *     vertical es cierre".
 *
 * CÓMO (técnica de los drawers nativos, p.ej. vaul):
 *   - touchmove NO-pasivo. En el PRIMER movimiento significativo decidimos la
 *     intención inspeccionando el scroller REAL bajo el dedo (incluye scrollers
 *     anidados, como la lista de mensajes del Chat):
 *       · sin scroller debajo            → drag (cerrar)
 *       · scroller y gesto diagonal/horiz → drag (cerrar) — el caso Instagram
 *       · scroller y vertical hacia abajo con scrollTop==0 → drag (cerrar) — hoja iOS
 *       · resto (vertical dentro del rango scrolleable) → scroll nativo
 *   - Si es drag: preventDefault (frena el scroll nativo antes de que arranque) y
 *     movemos el container. Si es scroll: soltamos, el navegador scrollea solo.
 *   - En ratón no hay conflicto (el scroll es rueda): drag desde cualquier lado.
 *
 * El drag transforma el modal-window-container (el window es absolute dentro →
 * viaja y escala con él). Al soltar: si superó el umbral, cierra por el flujo
 * normal del host (misma función que el botón); si no, rebote elástico.
 */

import gsap from 'gsap'

const DRAG_TO_CLOSE_ENABLED = true
const DRAG_ACTIVATION = 6          // px de dedo para comprometer la intención del gesto
const DRAG_RESISTANCE = 0.5        // la ventana recorre la mitad que el dedo (feel del Draggable original)
const DRAG_CLOSE_THRESHOLD = 100   // px de la VENTANA (ya con resistencia) hacia abajo para cerrar
const DRAG_SCALE_DIVISOR = 400     // a mayor divisor, menos encoge al arrastrar
const DRAG_EDGE_RADIUS = 32        // radius que gana un modal edge-to-edge al despegarse
const WHEEL_END_DEBOUNCE = 90      // ms sin eventos wheel = fin del gesto (la rueda no tiene "release")
const WHEEL_FLICK_VELOCITY = 1.5   // px/ms hacia abajo → flick: cierra YA, sin esperar el debounce
const WHEEL_FLICK_MIN_Y = 16       // px de ventana mínimos para que un flick cuente (evita blips)
const WHEEL_INERTIA_COOLDOWN = 250 // ms tras terminar en que se ignora la cola de inercia de macOS
const WHEEL_SCROLL_GUARD = 200     // ms tras el último wheel en que NO se arranca el cierre (evita
                                   // que la inercia de un scroll rápido hacia el tope se lea como cierre)

// Elementos que NO deben iniciar el drag: son interacciones por sí mismos.
const INTERACTIVE_SELECTOR = [
    'a[href]',
    'button',
    'input',
    'select',
    'textarea',
    '[contenteditable="true"]',
    '[role="button"]',
    '[role="slider"]',
].join(',')

function isEdgeToEdgeModal(modalWindow){
    const isFullScreen = modalWindow.classList.contains('full-screen')
    const isIncreased = modalWindow.classList.contains('increased')
    return (window.innerWidth < 680 && isIncreased) || isFullScreen
}

// El scroller vertical más cercano hacia arriba desde `target`, sin pasar del
// modalWindow. Devuelve null si no hay ninguno (→ zona de puro drag).
function findScrollableAncestor(target, modalWindow){
    let node = target instanceof Element ? target : null
    while(node){
        if(node.scrollHeight > node.clientHeight + 1){
            const overflowY = window.getComputedStyle(node).overflowY
            if(overflowY === 'auto' || overflowY === 'scroll') return node
        }
        if(node === modalWindow) break
        node = node.parentElement
    }
    return null
}

function isEligibleTarget(target, modalWindow){
    if(!(target instanceof Element)) return false
    if(target.closest('[data-no-drag]')) return false
    if(target.closest(INTERACTIVE_SELECTOR)) return false
    const handle = modalWindow.querySelector('[data-drag-handle]')
    if(handle && !target.closest('[data-drag-handle]')) return false
    return true
}

// Traduce el `scale` del drag al idioma que la función de cierre sí entiende.
//
// El cierre anima el container con `Flip.to(..., { scale: false })`: Flip usa
// width/height para el cambio de tamaño y NUNCA toca scaleX/scaleY, así que un
// scale dejado por el drag sobrevive al morph entero → los botones anchos
// aterrizan desplazados y el radius se ve escalado. Aquí ese scale se hornea en
// width/height reales (midiendo y anulando el desplazamiento, que no es
// predecible con aritmética en un flex item centrado) y se traspasa al
// modal-window, que sí cierra con `scale:true` y Flip lo devuelve a 1 solo.
function bakeDragTransform(modalWindowContainer, modalWindow){
    const scale = Number(gsap.getProperty(modalWindowContainer, 'scaleX')) || 1
    if(Math.abs(scale - 1) < 0.001) return

    const x = Number(gsap.getProperty(modalWindowContainer, 'x')) || 0
    const y = Number(gsap.getProperty(modalWindowContainer, 'y')) || 0
    const width = modalWindowContainer.offsetWidth
    const height = modalWindowContainer.offsetHeight
    const rectBefore = modalWindowContainer.getBoundingClientRect()

    gsap.set(modalWindowContainer, { scale: 1, width: width * scale, height: height * scale })
    gsap.set(modalWindow, { transformOrigin: '0 0', scale })

    const rectAfter = modalWindowContainer.getBoundingClientRect()
    gsap.set(modalWindowContainer, {
        x: x + (rectBefore.left - rectAfter.left),
        y: y + (rectBefore.top - rectAfter.top),
    })
}

/**
 * @param {object} opts
 * @param {(modalId:number)=>void} opts.close  – dispara el cierre del host (mismo que el botón)
 * @returns {{ setup:Function, teardown:Function }}
 */
export function useModalDrag({ close }){
    const layers = new Map()

    function teardown(modalId){
        const layer = layers.get(modalId)
        if(!layer) return
        layer.cleanup()
        layers.delete(modalId)
    }

    function setup(modalId, { container, modalWindow, modal, interrupt = null }){
        teardown(modalId)

        if(!DRAG_TO_CLOSE_ENABLED) return
        if(!container || !modalWindow) return
        if(modal?.modalConfig?.noDismiss) return

        // Estado del gesto en curso.
        let intent = null       // null (indeciso) | 'drag' | 'scroll'
        let startX = 0
        let startY = 0
        let dragElementY = 0    // recorrido vertical del DEDO (con resistencia); métrica de cierre
        let activePointerId = null
        let restingBorderRadius = null

        // Baseline: el transform del container en el instante en que se agarra. Con
        // el modal ASENTADO es identidad (0,0,1) → comportamiento de siempre. Si se
        // agarra a MEDIA animación de apertura, interrupt() asienta el modal donde
        // estaba visualmente y deja ahí un transform de compensación: ése es el
        // baseline, y el drag construye sobre él sin salto. springBack siempre va a
        // identidad → soltar sin cerrar TERMINA de abrir.
        let baseX = 0
        let baseY = 0
        let baseScale = 1
        const captureBaseline = () => {
            // interrupt() asienta el enter en curso (si lo hay) y deja el transform
            // de compensación en el container; si el modal ya estaba asentado, es
            // no-op y el transform es identidad.
            interrupt?.()
            baseX = Number(gsap.getProperty(container, 'x')) || 0
            baseY = Number(gsap.getProperty(container, 'y')) || 0
            baseScale = Number(gsap.getProperty(container, 'scaleX')) || 1
        }

        // ── Selección de texto (bug de desktop) ──────────────────────────────
        // Bloquear selectstart durante el drag, NO limpiar la selección con
        // removeAllRanges (eso causaba el "se deselecciona solo").
        let selectionLocked = false
        const blockSelectStart = (e) => e.preventDefault()
        const lockSelection = () => {
            if(selectionLocked) return
            selectionLocked = true
            document.addEventListener('selectstart', blockSelectStart)
            document.body.style.userSelect = 'none'
        }
        const unlockSelection = () => {
            if(!selectionLocked) return
            selectionLocked = false
            document.removeEventListener('selectstart', blockSelectStart)
            document.body.style.userSelect = ''
        }

        const applyEdgeRadius = () => {
            if(!isEdgeToEdgeModal(modalWindow)) return
            if(restingBorderRadius === null){
                restingBorderRadius = window.getComputedStyle(container).borderRadius
            }
            gsap.to(container, { borderRadius: `${DRAG_EDGE_RADIUS}px`, duration: 0.25, ease: 'power2.out' })
        }

        const moveTo = (fingerDx, fingerDy) => {
            dragElementY = fingerDy * DRAG_RESISTANCE
            gsap.set(container, {
                x: baseX + fingerDx * DRAG_RESISTANCE,
                y: baseY + dragElementY,
                scale: Math.max(0.1, baseScale * (1 - (dragElementY / DRAG_SCALE_DIVISOR))),
            })
        }

        const springBack = () => {
            gsap.to(container, { x: 0, y: 0, scale: 1, duration: 0.5, ease: 'elastic.out(0.5,0.5)' })
            if(restingBorderRadius !== null){
                gsap.to(container, { borderRadius: restingBorderRadius, duration: 0.3, ease: 'power2.out' })
            }
        }

        const beginDrag = () => {
            intent = 'drag'
            captureBaseline()
            lockSelection()
            applyEdgeRadius()
        }

        const endDrag = () => {
            unlockSelection()
            const closed = dragElementY > DRAG_CLOSE_THRESHOLD
            intent = null
            dragElementY = 0
            if(closed){
                bakeDragTransform(container, modalWindow)
                close(modalId)
            } else {
                springBack()
            }
        }

        const decideIntent = (target, dx, dy) => {
            const absX = Math.abs(dx)
            const absY = Math.abs(dy)
            if(absX < DRAG_ACTIVATION && absY < DRAG_ACTIVATION) return null

            const scroller = findScrollableAncestor(target, modalWindow)
            if(!scroller) return 'drag'

            const horizontalish = absX >= absY
            if(horizontalish) return 'drag'

            if(dy > 0 && scroller.scrollTop <= 0) return 'drag'
            return 'scroll'
        }

        // ── TÁCTIL ───────────────────────────────────────────────────────────
        let touchStartTarget = null
        const onTouchStart = (event) => {
            if(activePointerId !== null) return
            const touch = event.touches[0]
            if(!touch) return
            if(!isEligibleTarget(event.target, modalWindow)) return
            activePointerId = touch.identifier
            touchStartTarget = event.target
            startX = touch.clientX
            startY = touch.clientY
            intent = null
            dragElementY = 0
        }
        const onTouchMove = (event) => {
            if(activePointerId === null) return
            const touch = Array.from(event.touches).find(t => t.identifier === activePointerId)
            if(!touch) return

            const dx = touch.clientX - startX
            const dy = touch.clientY - startY

            if(intent === null){
                const decided = decideIntent(touchStartTarget, dx, dy)
                if(decided === null) return
                if(decided === 'scroll'){ intent = 'scroll'; return }
                beginDrag()
            }
            if(intent !== 'drag') return

            if(event.cancelable) event.preventDefault()
            moveTo(dx, dy)
        }
        const onTouchEnd = (event) => {
            if(activePointerId === null) return
            const stillDown = Array.from(event.touches).some(t => t.identifier === activePointerId)
            if(stillDown) return
            const wasDragging = intent === 'drag'
            activePointerId = null
            touchStartTarget = null
            if(wasDragging) endDrag()
            else intent = null
        }

        // ── RATÓN ────────────────────────────────────────────────────────────
        let mouseDown = false
        const onMouseDown = (event) => {
            if(event.button > 0) return
            if(!isEligibleTarget(event.target, modalWindow)) return
            mouseDown = true
            intent = null
            startX = event.clientX
            startY = event.clientY
            dragElementY = 0
        }
        const onMouseMove = (event) => {
            if(!mouseDown) return
            const dx = event.clientX - startX
            const dy = event.clientY - startY
            if(intent === null){
                if(Math.abs(dx) < DRAG_ACTIVATION && Math.abs(dy) < DRAG_ACTIVATION) return
                beginDrag()
            }
            moveTo(dx, dy)
        }
        const onMouseUp = () => {
            if(!mouseDown) return
            mouseDown = false
            if(intent === 'drag') endDrag()
            else intent = null
        }

        // ── RUEDA / TRACKPAD ─────────────────────────────────────────────────
        let wheelActive = false
        let wheelRawY = 0
        let wheelEndTimer = 0
        let wheelLastTime = 0
        let wheelVelocity = 0
        let wheelCooldownUntil = 0
        let wheelScrollUntil = 0

        const normalizeWheelDelta = (event) => (
            event.deltaMode === 1 ? event.deltaY * 16
            : event.deltaMode === 2 ? event.deltaY * window.innerHeight
            : event.deltaY
        )

        const finishWheel = (shouldClose, lastTime) => {
            window.removeEventListener('wheel', onWheelCapture, { capture: true })
            clearTimeout(wheelEndTimer)
            wheelActive = false
            wheelCooldownUntil = (lastTime || wheelLastTime) + WHEEL_INERTIA_COOLDOWN
            dragElementY = 0
            wheelRawY = 0
            wheelVelocity = 0
            wheelLastTime = 0
            if(shouldClose){
                swallowInertiaTail((lastTime || wheelLastTime) + WHEEL_INERTIA_COOLDOWN)
                bakeDragTransform(container, modalWindow)
                close(modalId)
            } else {
                springBack()
            }
        }

        const swallowInertiaTail = (until) => {
            const handler = (event) => {
                if(event.timeStamp >= until){
                    window.removeEventListener('wheel', handler, { capture: true })
                    return
                }
                if(normalizeWheelDelta(event) < 0){
                    event.preventDefault()
                    event.stopPropagation()
                    until = event.timeStamp + WHEEL_INERTIA_COOLDOWN
                }
            }
            window.addEventListener('wheel', handler, { passive: false, capture: true })
        }

        const endWheel = () => { if(wheelActive) finishWheel(false) }

        const feedWheel = (event) => {
            const downward = -normalizeWheelDelta(event)
            const now = event.timeStamp
            const dt = wheelLastTime ? Math.max(1, now - wheelLastTime) : 16
            wheelLastTime = now
            wheelVelocity = wheelVelocity * 0.4 + (downward / dt) * 0.6

            wheelRawY = Math.max(0, wheelRawY + downward)
            moveTo(0, wheelRawY)

            if(wheelVelocity > WHEEL_FLICK_VELOCITY && dragElementY > WHEEL_FLICK_MIN_Y){
                finishWheel(true, now); return
            }
            if(dragElementY > DRAG_CLOSE_THRESHOLD){
                finishWheel(true, now); return
            }
            clearTimeout(wheelEndTimer)
            wheelEndTimer = setTimeout(endWheel, WHEEL_END_DEBOUNCE)
        }

        function onWheelCapture(event){
            if(!wheelActive) return
            event.preventDefault()
            event.stopPropagation()
            feedWheel(event)
        }

        const onWheel = (event) => {
            if(wheelActive) return

            const raw = normalizeWheelDelta(event)
            const fingersDown = raw < 0
            const scroller = findScrollableAncestor(event.target, modalWindow)
            const innerCanScroll = scroller
                ? (fingersDown
                    ? scroller.scrollTop > 0
                    : scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1)
                : false

            if(innerCanScroll){
                wheelScrollUntil = event.timeStamp + WHEEL_SCROLL_GUARD
                return
            }

            if(event.target instanceof Element && event.target.closest('[data-no-drag]')){
                wheelScrollUntil = event.timeStamp + WHEEL_SCROLL_GUARD
                return
            }

            event.preventDefault()

            if(!fingersDown || event.timeStamp < wheelScrollUntil || event.timeStamp < wheelCooldownUntil){
                wheelScrollUntil = event.timeStamp + WHEEL_SCROLL_GUARD
                return
            }

            wheelActive = true
            wheelRawY = 0
            wheelVelocity = 0
            wheelLastTime = 0
            gsap.killTweensOf(container)
            captureBaseline()
            applyEdgeRadius()
            window.addEventListener('wheel', onWheelCapture, { passive: false, capture: true })
            feedWheel(event)
        }

        modalWindow.addEventListener('touchstart', onTouchStart, { passive: true })
        modalWindow.addEventListener('touchmove', onTouchMove, { passive: false })
        window.addEventListener('touchend', onTouchEnd, { passive: true })
        window.addEventListener('touchcancel', onTouchEnd, { passive: true })
        modalWindow.addEventListener('mousedown', onMouseDown)
        window.addEventListener('mousemove', onMouseMove)
        window.addEventListener('mouseup', onMouseUp)
        modalWindow.addEventListener('wheel', onWheel, { passive: false })

        layers.set(modalId, {
            cleanup(){
                modalWindow.removeEventListener('touchstart', onTouchStart)
                modalWindow.removeEventListener('touchmove', onTouchMove)
                window.removeEventListener('touchend', onTouchEnd)
                window.removeEventListener('touchcancel', onTouchEnd)
                modalWindow.removeEventListener('mousedown', onMouseDown)
                window.removeEventListener('mousemove', onMouseMove)
                window.removeEventListener('mouseup', onMouseUp)
                modalWindow.removeEventListener('wheel', onWheel)
                window.removeEventListener('wheel', onWheelCapture, { capture: true })
                clearTimeout(wheelEndTimer)
                unlockSelection()
            },
        })
    }

    return { setup, teardown }
}