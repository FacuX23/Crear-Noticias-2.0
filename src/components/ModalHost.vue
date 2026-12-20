<script setup>
import { useModalStore } from './modal.js'
import { nextTick } from 'vue'
import { Flip } from 'gsap/Flip'
import { CustomEase } from 'gsap/CustomEase'
import { SplitText } from 'gsap/SplitText'
import gsap from 'gsap'
import { createMotion, spring, easing, Easing } from './composables/useLiquidMotion.js'
import { useModalDrag } from './composables/useModalDrag.js'

gsap.registerPlugin(Flip)
gsap.registerPlugin(CustomEase)
gsap.registerPlugin(SplitText)
const modalStore = useModalStore()

// Arrastrar-para-cerrar. El gesto vive en su propio composable (ver ahí el porqué
// del touchmove no-pasivo en vez de Draggable/touch-action). El host sólo lo
// monta cuando el modal se asienta y lo desmonta al empezar el cierre.
const modalDrag = useModalDrag({ close: (id) => modalStore.close(id) })
const SHARED_ITEM_ATTR = 'data-shared-item'
const SHARED_SPLIT_ATTR = 'data-shared-split'
const SHARED_SCROLL_COMPENSATION_MAX_PAIRS = 16
const SCROLL_COMPENSATION_EPSILON = 0.5
const activeSharedGhostLayers = new Map()
const activeSharedSplitLayers = new Map()
const activeOriginSharedOpacityLayers = new Map()
const activeModalA11yLayers = new Map()
const activeOriginHideLayers = new Map()
const activeLiquidGooLayers = new Map()
const activeLiquidMotionLayers = new Map()

function removeActiveLiquidGooLayer(modalId){
    const activeLayer = activeLiquidGooLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.cleanup()
    activeLiquidGooLayers.delete(modalId)
}

function registerActiveLiquidGooLayer(modalId, layerController){
    removeActiveLiquidGooLayer(modalId)
    activeLiquidGooLayers.set(modalId, layerController)
}

// Motion layer: rastrea el motor + gsap tweens del enter para poder matarlos
// si el leave llega antes de que el enter complete. Sin esto, ambos motores
// escriben al mismo borderRadius/top/left → race condition y valores intermedios
// extraños (ej. el radius se queda "cuadradito" porque el enter sobrescribe el
// leave en el último frame).
function removeActiveLiquidMotionLayer(modalId){
    const activeLayer = activeLiquidMotionLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.kill()
    activeLiquidMotionLayers.delete(modalId)
}

function registerActiveLiquidMotionLayer(modalId, layerController){
    removeActiveLiquidMotionLayer(modalId)
    activeLiquidMotionLayers.set(modalId, layerController)
}

function removeActiveOriginHideLayer(modalId){
    const activeLayer = activeOriginHideLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.restore()
    activeOriginHideLayers.delete(modalId)
}

function restoreActiveOriginHideLayerPointerEvents(modalId){
    const activeLayer = activeOriginHideLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.restorePointerEvents()
}

function registerActiveOriginHideLayer(modalId, layerController){
    removeActiveOriginHideLayer(modalId)
    activeOriginHideLayers.set(modalId, layerController)
}

function hideOriginForModal(modalId, modal){
    removeActiveOriginHideLayer(modalId)

    if(!modal?.modalConfig?.hideOrigin) return

    const originElement = modal.originElement
    if(!(originElement instanceof HTMLElement)) return

    // Si reabren el mismo origen mientras un cierre anterior aún tiene un fade
    // in del origen corriendo (gsap.to opacity:1) o un setTimeout pendiente de
    // restore(): matar tweens activos e invalidar cualquier layer anterior
    // sobre este mismo origen. Sin esto, el cierre viejo "gana" y la opacity
    // termina en 1 aunque acabamos de aplicar hideOrigin.
    gsap.killTweensOf(originElement, 'opacity')
    for(const [otherId, otherLayer] of activeOriginHideLayers.entries()){
        if(otherLayer.originElement === originElement){
            otherLayer.restored = true
            otherLayer.pointerRestored = true
            activeOriginHideLayers.delete(otherId)
        }
    }

    const previousInlineOpacity = originElement.style.opacity
    const previousInlineTransition = originElement.style.transition
    const previousInlinePointerEvents = originElement.style.pointerEvents
    const opacityTransition = 'opacity 160ms ease'
    const hasTransition = previousInlineTransition
        .split(',')
        .map(token => token.trim())
        .filter(Boolean)
        .includes(opacityTransition)

    originElement.style.transition = hasTransition
        ? previousInlineTransition
        : previousInlineTransition
            ? `${previousInlineTransition}, ${opacityTransition}`
            : opacityTransition

    originElement.style.opacity = '0'
    originElement.style.pointerEvents = 'none'

    const layerController = {
        originElement,
        restored: false,
        pointerRestored: false,
        restorePointerEvents(){
            if(layerController.pointerRestored) return
            layerController.pointerRestored = true
            originElement.style.pointerEvents = previousInlinePointerEvents
        },
        restore(){
            if(layerController.restored) return
            layerController.restored = true
            layerController.pointerRestored = true
            originElement.style.opacity = previousInlineOpacity
            originElement.style.transition = previousInlineTransition
            originElement.style.pointerEvents = previousInlinePointerEvents
        },
    }

    registerActiveOriginHideLayer(modalId, layerController)
}

function isTopMostOpenModal(modalId){
    const openStack = modalStore.stack.filter(m => !m.closing)
    const topModal = openStack[openStack.length - 1]
    return topModal?.id === modalId
}

function getFocusableElements(container){
    const selector = [
        'a[href]',
        'area[href]',
        'button:not([disabled])',
        'input:not([disabled]):not([type="hidden"])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        'iframe',
        'object',
        'embed',
        '[contenteditable="true"]',
        '[tabindex]:not([tabindex="-1"])',
    ].join(',')

    return Array.from(container.querySelectorAll(selector)).filter(node => {
        if(!(node instanceof HTMLElement)) return false
        if(node.hasAttribute('disabled')) return false
        if(node.getAttribute('aria-hidden') === 'true') return false
        const computed = window.getComputedStyle(node)
        return computed.display !== 'none' && computed.visibility !== 'hidden'
    })
}

function isValidInitialFocusCandidate(node){
    if(!(node instanceof HTMLElement)) return false
    if(node.hasAttribute('disabled')) return false
    if(node.getAttribute('aria-hidden') === 'true') return false
    const computed = window.getComputedStyle(node)
    return computed.display !== 'none' && computed.visibility !== 'hidden'
}

function focusModalInitialTarget(modalWindow){
    const preferredTargets = Array.from(modalWindow.querySelectorAll('[data-autofocus], [autofocus]'))
        .filter(isValidInitialFocusCandidate)

    for(const target of preferredTargets){
        target.focus({ preventScroll: true })
        if(document.activeElement === target) return
    }

    const focusableElements = getFocusableElements(modalWindow)
    const fallbackTarget = focusableElements[0] ?? modalWindow
    fallbackTarget.focus({ preventScroll: true })
}

function removeActiveModalA11yLayer(modalId){
    const activeLayer = activeModalA11yLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.cleanup()
    activeModalA11yLayers.delete(modalId)
}

function registerModalA11yLayer(modalId, layerController){
    removeActiveModalA11yLayer(modalId)
    activeModalA11yLayers.set(modalId, layerController)
}

function setupModalA11y(modalId, modalWindow){
    removeActiveModalA11yLayer(modalId)

    if(!modalWindow) return

    const activeElement = document.activeElement
    const previousFocusedElement = activeElement instanceof HTMLElement ? activeElement : null
    const previousTabIndex = modalWindow.getAttribute('tabindex')

    if(!modalWindow.hasAttribute('tabindex')){
        modalWindow.setAttribute('tabindex', '-1')
    }

    requestAnimationFrame(() => {
        if(!modalWindow.isConnected || !isTopMostOpenModal(modalId)) return
        // noAutoFocus: foca el diálogo en vez del primer input. En mobile evita
        // que el teclado abra a mitad del morph (resize del viewport + reflow
        // compitiendo con el Flip = jank). El trap de Tab y Escape siguen intactos.
        const modal = modalStore.stack.find(m => m.id === modalId)
        if(modal?.modalConfig?.noAutoFocus === true){
            modalWindow.focus({ preventScroll: true })
            return
        }
        focusModalInitialTarget(modalWindow)
    })

    const onKeyDown = (event) => {
        if(!isTopMostOpenModal(modalId)) return

        if(event.key === 'Escape'){
            event.preventDefault()
            const currentModal = modalStore.stack.find(m => m.id === modalId)
            if(currentModal?.modalConfig?.noDismiss) return
            modalStore.close(modalId)
            return
        }

        if(event.key !== 'Tab') return

        const focusableElements = getFocusableElements(modalWindow)
        if(!focusableElements.length){
            event.preventDefault()
            modalWindow.focus({ preventScroll: true })
            return
        }

        const first = focusableElements[0]
        const last = focusableElements[focusableElements.length - 1]
        const active = document.activeElement
        const isInsideModal = active instanceof Node ? modalWindow.contains(active) : false

        if(event.shiftKey){
            if(active === first || !isInsideModal){
                event.preventDefault()
                last.focus({ preventScroll: true })
            }
            return
        }

        if(active === last || !isInsideModal){
            event.preventDefault()
            first.focus({ preventScroll: true })
        }
    }

    document.addEventListener('keydown', onKeyDown, true)

    const layerController = {
        cleaned: false,
        cleanup(){
            if(layerController.cleaned) return
            layerController.cleaned = true
            document.removeEventListener('keydown', onKeyDown, true)

            if(previousTabIndex === null){
                modalWindow.removeAttribute('tabindex')
            } else {
                modalWindow.setAttribute('tabindex', previousTabIndex)
            }

            if(previousFocusedElement && previousFocusedElement.isConnected){
                previousFocusedElement.focus({ preventScroll: true })
            }
        },
    }

    registerModalA11yLayer(modalId, layerController)
}

function removeAllActiveSharedGhostLayers(){
    activeSharedGhostLayers.forEach(layerController => {
        layerController.cleanup()
    })
    activeSharedGhostLayers.clear()
}

function removeActiveSharedGhostLayer(modalId){
    const activeLayer = activeSharedGhostLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.cleanup()
    activeSharedGhostLayers.delete(modalId)
}

function registerActiveSharedGhostLayer(modalId, layerController){
    removeActiveSharedGhostLayer(modalId)
    activeSharedGhostLayers.set(modalId, layerController)
}

function removeAllActiveSharedSplitLayers(){
    activeSharedSplitLayers.forEach(layer => {
        if(layer.timeline) layer.timeline.kill()
        layer.cleanup()
    })
    activeSharedSplitLayers.clear()
}

function removeActiveSharedSplitLayer(modalId){
    const layer = activeSharedSplitLayers.get(modalId)
    if(!layer) return
    if(layer.timeline) layer.timeline.kill()
    layer.cleanup()
    activeSharedSplitLayers.delete(modalId)
}

function registerActiveSharedSplitLayer(modalId, layerController){
    removeActiveSharedSplitLayer(modalId)
    activeSharedSplitLayers.set(modalId, layerController)
}

function removeActiveOriginSharedOpacityLayer(modalId){
    const activeLayer = activeOriginSharedOpacityLayers.get(modalId)
    if(!activeLayer) return
    activeLayer.restore()
    activeOriginSharedOpacityLayers.delete(modalId)
}

function registerActiveOriginSharedOpacityLayer(modalId, entries){
    removeActiveOriginSharedOpacityLayer(modalId)

    if(!entries.length) return

    const layerController = {
        restored: false,
        restore(){
            if(layerController.restored) return
            layerController.restored = true
            entries.forEach(entry => {
                entry.node.style.opacity = entry.opacity
            })
        },
    }

    activeOriginSharedOpacityLayers.set(modalId, layerController)
}

function buildSharedItemRelations(originElement, modalWindow){
    const originSharedItems = Array.from(originElement.querySelectorAll(`[${SHARED_ITEM_ATTR}]`))
    const modalSharedItems = Array.from(modalWindow.querySelectorAll(`[${SHARED_ITEM_ATTR}]`))

    const groupByKey = (items) => items.reduce((acc, item) => {
        const key = item.dataset.sharedItem
        if(!key) return acc
        if(!acc.has(key)) acc.set(key, [])
        acc.get(key).push(item)
        return acc
    }, new Map())

    const originSharedItemsByKey = groupByKey(originSharedItems)
    const modalSharedItemsByKey = groupByKey(modalSharedItems)

    return Array.from(originSharedItemsByKey.entries())
        .map(([key, originNodes]) => ({
            key,
            originNodes,
            modalNodes: modalSharedItemsByKey.get(key) || [],
        }))
        .filter(relation => relation.modalNodes.length > 0)
}

function flattenSharedItemPairs(sharedItemRelations){
    return sharedItemRelations.flatMap(relation => {
        const pairCount = Math.min(relation.originNodes.length, relation.modalNodes.length)
        return Array.from({ length: pairCount }, (_, index) => ({
            key: relation.key,
            originNode: relation.originNodes[index],
            modalNode: relation.modalNodes[index],
        }))
    })
}

function separateSplitPairs(pairs){
    const regular = []
    const split = []
    for(const pair of pairs){
        const splitType = pair.modalNode.getAttribute(SHARED_SPLIT_ATTR)
            || pair.originNode.getAttribute(SHARED_SPLIT_ATTR)
        if(splitType){
            const rawStagger = pair.modalNode.getAttribute('data-shared-split-stagger')
                || pair.originNode.getAttribute('data-shared-split-stagger')
            split.push({ ...pair, splitType, stagger: rawStagger ? parseFloat(rawStagger) : 0 })
        } else {
            regular.push(pair)
        }
    }
    return { regular, split }
}

function getMaxSplitStagger(splitPairs){
    let max = 0
    for(const pair of splitPairs){
        if(pair.stagger > max) max = pair.stagger
    }
    return max
}

function prepareSplitGhostsForOpen(splitPairs, modalId){
    if(!splitPairs.length) return null

    const stagger = getMaxSplitStagger(splitPairs)
    const overlay = document.createElement('div')
    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        zIndex: '2001',
    })
    document.body.appendChild(overlay)

    const allEntries = []
    const restoreFns = []

    // Phase 1: mutate — split all nodes back-to-back (no reads in between)
    const splitData = splitPairs.map(pair => {
        const type = pair.splitType === 'words' ? 'words' : 'chars'
        return {
            pair,
            type,
            originSplit: new SplitText(pair.originNode, { type }),
            modalSplit: new SplitText(pair.modalNode, { type }),
        }
    })

    // Phase 2: read — styles + rects for every pair in a single batched layout pass
    const measured = splitData.map(({ pair, type, originSplit, modalSplit }) => {
        const originStyles = window.getComputedStyle(pair.originNode)
        const modalStyles = window.getComputedStyle(pair.modalNode)
        const originFontPx = parseFloat(originStyles.fontSize)
        const modalFontPx = parseFloat(modalStyles.fontSize)
        const fromScale = modalFontPx > 0 ? originFontPx / modalFontPx : 1

        const originPieces = originSplit[type].map(piece => ({
            text: piece.textContent,
            rect: piece.getBoundingClientRect(),
        }))
        const modalPieces = modalSplit[type].map(piece => ({
            text: piece.textContent,
            rect: piece.getBoundingClientRect(),
        }))

        return { pair, originStyles, modalStyles, fromScale, originPieces, modalPieces }
    })

    // Phase 3: mutate — revert all splits back-to-back
    splitData.forEach(({ originSplit, modalSplit }) => {
        originSplit.revert()
        modalSplit.revert()
    })

    // Phase 4: build ghosts into a fragment (single DOM insertion at the end)
    const fragment = document.createDocumentFragment()

    for(const data of measured){
        const { pair, originStyles, modalStyles, fromScale, originPieces, modalPieces } = data

        const modalInlineVis = pair.modalNode.style.visibility
        pair.modalNode.style.visibility = 'hidden'
        restoreFns.push(() => { pair.modalNode.style.visibility = modalInlineVis })

        const count = Math.min(originPieces.length, modalPieces.length)

        for(let i = 0; i < count; i++){
            const oRect = originPieces[i].rect
            const mRect = modalPieces[i].rect

            const ghost = document.createElement('span')
            ghost.textContent = modalPieces[i].text
            Object.assign(ghost.style, {
                position: 'fixed',
                top: `${mRect.top}px`,
                left: `${mRect.left}px`,
                margin: '0',
                padding: '0',
                display: 'inline-block',
                lineHeight: '1',
                whiteSpace: 'pre',
                font: modalStyles.font,
                fontSize: modalStyles.fontSize,
                fontWeight: modalStyles.fontWeight,
                letterSpacing: modalStyles.letterSpacing,
                color: modalStyles.color,
                transformOrigin: 'top left',
                pointerEvents: 'none',
                willChange: 'transform',
            })

            fragment.appendChild(ghost)
            allEntries.push({
                ghost,
                fromX: oRect.left - mRect.left,
                fromY: oRect.top - mRect.top,
                fromScale,
                originColor: originStyles.color,
            })
        }
    }

    overlay.appendChild(fragment)

    return {
        entries: allEntries,
        stagger,
        cleanup(){
            allEntries.forEach(({ ghost }) => ghost.remove())
            restoreFns.forEach(fn => fn())
            overlay.remove()
        },
    }
}

// contentScale: escala visual que el drag-to-close dejó en el modal-window. Los
// rects (mRect) ya la incluyen, pero fromScale se deriva de font-size computados
// —una propiedad de layout, inmune al transform del ancestro—, así que hay que
// aplicársela a mano o las palabras arrancan a tamaño completo sobre posiciones
// comprimidas (se solapan). Sin drag vale 1 y todo queda como estaba.
function prepareSplitGhostsForClose(splitPairs, modalId, contentScale = 1){
    if(!splitPairs.length) return null

    const stagger = getMaxSplitStagger(splitPairs)
    const overlay = document.createElement('div')
    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        zIndex: '2001',
    })
    document.body.appendChild(overlay)

    const allEntries = []
    const pairShells = []
    const restoreFns = []

    // Phase 0: read origin rects while layout is clean (pre-mutation)
    const preOriginRects = splitPairs.map(pair => pair.originNode.getBoundingClientRect())

    // Phase 1: mutate — split all nodes back-to-back
    const splitData = splitPairs.map(pair => {
        const type = pair.splitType === 'words' ? 'words' : 'chars'
        return {
            pair,
            type,
            originSplit: new SplitText(pair.originNode, { type }),
            modalSplit: new SplitText(pair.modalNode, { type }),
        }
    })

    // Phase 2: read — styles + piece rects in a single batched layout pass
    const measured = splitData.map(({ pair, type, originSplit, modalSplit }, pairIndex) => {
        const originStyles = window.getComputedStyle(pair.originNode)
        const modalStyles = window.getComputedStyle(pair.modalNode)
        const originFontPx = parseFloat(originStyles.fontSize)
        const modalFontPx = parseFloat(modalStyles.fontSize)
        const fromScale = originFontPx > 0 ? (modalFontPx * contentScale) / originFontPx : 1

        const modalPieces = modalSplit[type].map(piece => ({
            text: piece.textContent,
            rect: piece.getBoundingClientRect(),
        }))
        const originPieces = originSplit[type].map(piece => ({
            text: piece.textContent,
            rect: piece.getBoundingClientRect(),
        }))

        return {
            pair,
            originStyles,
            modalStyles,
            fromScale,
            originPieces,
            modalPieces,
            originRectStart: preOriginRects[pairIndex],
        }
    })

    // Phase 3: mutate — revert all splits back-to-back
    splitData.forEach(({ originSplit, modalSplit }) => {
        originSplit.revert()
        modalSplit.revert()
    })

    // Phase 4: build shells and ghosts (fragment per shell)
    for(const data of measured){
        const { pair, originStyles, modalStyles, fromScale, originPieces, modalPieces, originRectStart } = data

        const originInlineVis = pair.originNode.style.visibility
        pair.originNode.style.visibility = 'hidden'
        restoreFns.push(() => { pair.originNode.style.visibility = originInlineVis })

        const pairShell = document.createElement('div')
        Object.assign(pairShell.style, {
            position: 'fixed',
            inset: '0',
            pointerEvents: 'none',
        })
        overlay.appendChild(pairShell)

        pairShells.push({
            shell: pairShell,
            originNode: pair.originNode,
            originRectStart,
            lastDeltaX: 0,
            lastDeltaY: 0,
            hasAppliedTransform: false,
        })

        const count = Math.min(originPieces.length, modalPieces.length)
        const shellFragment = document.createDocumentFragment()

        for(let i = 0; i < count; i++){
            const oRect = originPieces[i].rect
            const mRect = modalPieces[i].rect

            const ghost = document.createElement('span')
            ghost.textContent = originPieces[i].text
            Object.assign(ghost.style, {
                position: 'absolute',
                top: `${oRect.top}px`,
                left: `${oRect.left}px`,
                margin: '0',
                padding: '0',
                display: 'inline-block',
                lineHeight: '1',
                whiteSpace: 'pre',
                font: originStyles.font,
                fontSize: originStyles.fontSize,
                fontWeight: originStyles.fontWeight,
                letterSpacing: originStyles.letterSpacing,
                color: originStyles.color,
                transformOrigin: 'top left',
                pointerEvents: 'none',
                willChange: 'transform',
            })

            shellFragment.appendChild(ghost)
            allEntries.push({
                ghost,
                fromX: mRect.left - oRect.left,
                fromY: mRect.top - oRect.top,
                fromScale,
                modalColor: modalStyles.color,
            })
        }

        pairShell.appendChild(shellFragment)
    }

    // Scroll compensation
    const enableScrollCompensation = pairShells.length > 0 && pairShells.length <= SHARED_SCROLL_COMPENSATION_MAX_PAIRS
    let rafId = 0
    const syncShellOffsets = () => {
        rafId = 0
        pairShells.forEach(entry => {
            const currentRect = entry.originNode.getBoundingClientRect()
            const deltaX = currentRect.left - entry.originRectStart.left
            const deltaY = currentRect.top - entry.originRectStart.top

            const movedEnough =
                Math.abs(deltaX - entry.lastDeltaX) >= SCROLL_COMPENSATION_EPSILON ||
                Math.abs(deltaY - entry.lastDeltaY) >= SCROLL_COMPENSATION_EPSILON

            if(!movedEnough) return

            const isNeutral =
                Math.abs(deltaX) < SCROLL_COMPENSATION_EPSILON &&
                Math.abs(deltaY) < SCROLL_COMPENSATION_EPSILON

            if(isNeutral){
                if(entry.hasAppliedTransform){
                    entry.shell.style.transform = ''
                    entry.hasAppliedTransform = false
                }
                return
            }

            entry.shell.style.transform = `translate(${deltaX}px, ${deltaY}px)`
            entry.hasAppliedTransform = true
            entry.lastDeltaX = deltaX
            entry.lastDeltaY = deltaY
        })
    }
    const requestShellSync = () => {
        if(!enableScrollCompensation) return
        if(rafId) return
        rafId = requestAnimationFrame(syncShellOffsets)
    }

    if(enableScrollCompensation){
        document.addEventListener('scroll', requestShellSync, { capture: true, passive: true })
        window.addEventListener('resize', requestShellSync, { passive: true })
    }

    return {
        entries: allEntries,
        stagger,
        cleanup(){
            if(enableScrollCompensation){
                document.removeEventListener('scroll', requestShellSync, true)
                window.removeEventListener('resize', requestShellSync)
            }
            if(rafId){
                cancelAnimationFrame(rafId)
                rafId = 0
            }
            allEntries.forEach(({ ghost }) => ghost.remove())
            restoreFns.forEach(fn => fn())
            overlay.remove()
        },
    }
}

function applyComputedStylesToGhost(ghostNode, sourceNode){
    const computed = window.getComputedStyle(sourceNode)
    const display = computed.display === 'inline' ? 'inline-block' : computed.display

    Object.assign(ghostNode.style, {
        display,
        font: computed.font,
        fontFamily: computed.fontFamily,
        fontSize: computed.fontSize,
        fontStyle: computed.fontStyle,
        fontWeight: computed.fontWeight,
        lineHeight: computed.lineHeight,
        letterSpacing: computed.letterSpacing,
        verticalAlign: computed.verticalAlign,
        color: computed.color,
        textTransform: computed.textTransform,
        textAlign: computed.textAlign,
        whiteSpace: computed.whiteSpace,
        wordBreak: computed.wordBreak,
        overflowWrap: computed.overflowWrap,
        padding: computed.padding,
        border: computed.border,
        borderRadius: computed.borderRadius,
        background: computed.background,
    })
}

function prepareSharedFlipGhosts(sharedItemPairs, modalId){
    if(!sharedItemPairs.length) return null

    removeActiveSharedGhostLayer(modalId)

    const overlay = document.createElement('div')
    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        zIndex: '2000',
    })
    document.body.appendChild(overlay)

    const entries = sharedItemPairs.map((pair, index) => {
        const flipId = `modal-shared-${modalId}-${pair.key}-${index}`

        const originInline = {
            display: pair.originNode.style.display,
            width: pair.originNode.style.width,
            height: pair.originNode.style.height,
            flex: pair.originNode.style.flex,
        }

        const modalInlineVisibility = pair.modalNode.style.visibility

        // Normalize origin node to intrinsic content box before state capture.
        const originDisplay = window.getComputedStyle(pair.originNode).display
        const originRect = pair.originNode.getBoundingClientRect()
        const originContentWidth = Math.ceil(pair.originNode.scrollWidth)
        const originContentHeight = Math.ceil(pair.originNode.scrollHeight)

        if(originDisplay === 'inline'){
            pair.originNode.style.display = 'inline-block'
        }
        pair.originNode.style.width = `${originContentWidth > 0 ? originContentWidth : Math.ceil(originRect.width)}px`
        pair.originNode.style.height = `${originContentHeight > 0 ? originContentHeight : Math.ceil(originRect.height)}px`
        pair.originNode.style.flex = 'none'

        const modalRect = pair.modalNode.getBoundingClientRect()
        const ghostNode = pair.modalNode.cloneNode(true)
        applyComputedStylesToGhost(ghostNode, pair.modalNode)
        Object.assign(ghostNode.style, {
            position: 'fixed',
            margin: '0',
            top: `${modalRect.top}px`,
            left: `${modalRect.left}px`,
            width: `${modalRect.width}px`,
            height: `${modalRect.height}px`,
            boxSizing: 'border-box',
            pointerEvents: 'none',
            willChange: 'transform',
        })

        pair.modalNode.style.visibility = 'hidden'
        overlay.appendChild(ghostNode)

        pair.originNode.setAttribute('data-flip-id', flipId)
        ghostNode.setAttribute('data-flip-id', flipId)

        return {
            ...pair,
            flipId,
            ghostNode,
            originInline,
            modalInlineVisibility,
        }
    })

    const state = Flip.getState(entries.map(entry => entry.originNode))

    entries.forEach(entry => {
        entry.originNode.removeAttribute('data-flip-id')
        entry.originNode.style.display = entry.originInline.display
        entry.originNode.style.width = entry.originInline.width
        entry.originNode.style.height = entry.originInline.height
        entry.originNode.style.flex = entry.originInline.flex
    })

    const layerController = {
        cleaned: false,
        cleanup(){
            if(layerController.cleaned) return
            layerController.cleaned = true
            entries.forEach(entry => {
                entry.ghostNode.removeAttribute('data-flip-id')
                entry.modalNode.style.visibility = entry.modalInlineVisibility
                entry.ghostNode.remove()
            })
            overlay.remove()
        },
    }

    registerActiveSharedGhostLayer(modalId, layerController)

    return {
        state,
        ghostNodes: entries.map(entry => entry.ghostNode),
        cleanup(){
            layerController.cleanup()
            if(activeSharedGhostLayers.get(modalId) === layerController){
                activeSharedGhostLayers.delete(modalId)
            }
        }
    }
}

function prepareSharedFlipGhostsForClose(sharedItemPairs, modalId){
    if(!sharedItemPairs.length) return null

    removeActiveSharedGhostLayer(modalId)

    const overlay = document.createElement('div')
    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        zIndex: '2000',
    })
    document.body.appendChild(overlay)

    const entries = sharedItemPairs.map((pair, index) => {
        const flipId = `modal-shared-close-${modalId}-${pair.key}-${index}`

        const modalInline = {
            display: pair.modalNode.style.display,
            width: pair.modalNode.style.width,
            height: pair.modalNode.style.height,
            flex: pair.modalNode.style.flex,
        }

        const originInlineVisibility = pair.originNode.style.visibility

        const modalDisplay = window.getComputedStyle(pair.modalNode).display
        const modalRect = pair.modalNode.getBoundingClientRect()
        const modalContentWidth = Math.ceil(pair.modalNode.scrollWidth)
        const modalContentHeight = Math.ceil(pair.modalNode.scrollHeight)

        if(modalDisplay === 'inline'){
            pair.modalNode.style.display = 'inline-block'
        }
        pair.modalNode.style.width = `${modalContentWidth > 0 ? modalContentWidth : Math.ceil(modalRect.width)}px`
        pair.modalNode.style.height = `${modalContentHeight > 0 ? modalContentHeight : Math.ceil(modalRect.height)}px`
        pair.modalNode.style.flex = 'none'

        const originRect = pair.originNode.getBoundingClientRect()
        const ghostShell = document.createElement('div')
        Object.assign(ghostShell.style, {
            position: 'fixed',
            margin: '0',
            top: `${originRect.top}px`,
            left: `${originRect.left}px`,
            width: `${originRect.width}px`,
            height: `${originRect.height}px`,
            boxSizing: 'border-box',
            pointerEvents: 'none',
            willChange: 'transform',
        })

        const ghostNode = pair.originNode.cloneNode(true)
        applyComputedStylesToGhost(ghostNode, pair.originNode)
        Object.assign(ghostNode.style, {
            position: 'absolute',
            margin: '0',
            top: '0',
            left: '0',
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            pointerEvents: 'none',
            willChange: 'transform',
        })

        pair.originNode.style.visibility = 'hidden'
        ghostShell.appendChild(ghostNode)
        overlay.appendChild(ghostShell)

        pair.modalNode.setAttribute('data-flip-id', flipId)
        ghostNode.setAttribute('data-flip-id', flipId)

        return {
            ...pair,
            flipId,
            originRectStart: originRect,
            lastDeltaX: 0,
            lastDeltaY: 0,
            hasAppliedTransform: false,
            ghostShell,
            ghostNode,
            modalInline,
            originInlineVisibility,
        }
    })

    const state = Flip.getState(entries.map(entry => entry.modalNode))

    entries.forEach(entry => {
        entry.modalNode.removeAttribute('data-flip-id')
        entry.modalNode.style.display = entry.modalInline.display
        entry.modalNode.style.width = entry.modalInline.width
        entry.modalNode.style.height = entry.modalInline.height
        entry.modalNode.style.flex = entry.modalInline.flex
    })

    const enableSharedScrollCompensation = entries.length > 0 && entries.length <= SHARED_SCROLL_COMPENSATION_MAX_PAIRS
    let rafId = 0
    const syncGhostShellOffsets = () => {
        rafId = 0
        entries.forEach(entry => {
            const currentOriginRect = entry.originNode.getBoundingClientRect()
            const deltaX = currentOriginRect.left - entry.originRectStart.left
            const deltaY = currentOriginRect.top - entry.originRectStart.top

            const movedEnough =
                Math.abs(deltaX - entry.lastDeltaX) >= SCROLL_COMPENSATION_EPSILON ||
                Math.abs(deltaY - entry.lastDeltaY) >= SCROLL_COMPENSATION_EPSILON

            if(!movedEnough) return

            const isNeutral =
                Math.abs(deltaX) < SCROLL_COMPENSATION_EPSILON &&
                Math.abs(deltaY) < SCROLL_COMPENSATION_EPSILON

            if(isNeutral){
                if(entry.hasAppliedTransform){
                    entry.ghostShell.style.transform = ''
                    entry.hasAppliedTransform = false
                }
                return
            }

            entry.ghostShell.style.transform = `translate(${deltaX}px, ${deltaY}px)`
            entry.hasAppliedTransform = true
            entry.lastDeltaX = deltaX
            entry.lastDeltaY = deltaY
        })
    }
    const requestGhostShellSync = () => {
        if(!enableSharedScrollCompensation) return
        if(rafId) return
        rafId = requestAnimationFrame(syncGhostShellOffsets)
    }

    if(enableSharedScrollCompensation){
        document.addEventListener('scroll', requestGhostShellSync, { capture: true, passive: true })
        window.addEventListener('resize', requestGhostShellSync, { passive: true })
    }

    const layerController = {
        cleaned: false,
        cleanup(){
            if(layerController.cleaned) return
            layerController.cleaned = true
            if(enableSharedScrollCompensation){
                document.removeEventListener('scroll', requestGhostShellSync, true)
                window.removeEventListener('resize', requestGhostShellSync)
            }
            if(rafId){
                cancelAnimationFrame(rafId)
                rafId = 0
            }
            entries.forEach(entry => {
                entry.ghostNode.removeAttribute('data-flip-id')
                entry.originNode.style.visibility = entry.originInlineVisibility
                entry.ghostShell.remove()
            })
            overlay.remove()
        },
    }

    registerActiveSharedGhostLayer(modalId, layerController)

    return {
        state,
        ghostNodes: entries.map(entry => entry.ghostNode),
        cleanup(){
            layerController.cleanup()
            if(activeSharedGhostLayers.get(modalId) === layerController){
                activeSharedGhostLayers.delete(modalId)
            }
        }
    }
}

// vue transition hooks
function onBeforeEnter(el){
    gsap.set(el, { opacity: 0 })
}
// El backdrop (el) arranca en opacity 0: fundido de entrada en vez del
// snap a 1 (el backdrop aparecía sin transición al abrir cualquier modal).
function fadeBackdropIn(el, duration = 0.3){
    gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration, ease: 'power1.out', overwrite: 'auto' })
}
function onEnter(el, done){
    removeAllActiveSharedGhostLayers()
    removeAllActiveSharedSplitLayers()
    
    const modalId = parseInt(el.dataset.modalId)
    const modal = modalStore.stack.find(m => m.id === modalId)

    if(!modal || !modal.flipId){
        fadeBackdropIn(el)
        const modalWindow = el.querySelector('.modal-window')
        if (modalWindow) {
            const isMobileViewport = window.innerWidth < 680
            const hasMobileScale = typeof modal?.modalConfig?.mobileScale === 'boolean'
            const hasDesktopScale = typeof modal?.modalConfig?.desktopScale === 'boolean'
            const scaleEnabled = isMobileViewport
                ? (hasMobileScale ? modal.modalConfig.mobileScale : true)
                : (hasDesktopScale ? modal.modalConfig.desktopScale : true)
            const initialOverflow = modalWindow.style.overflow
    modalWindow.style.overflow = 'hidden'
    // El container recorta a la ventana durante el morph: es lo que hace que
    // la modal se vea NACER del botón. Sin esto el contenido blanco se dibuja
    // a tamaño completo desde el frame 0 y no se percibe el morph.
    modalWindowContainer.style.overflow = 'hidden'
            modalWindow.style.position = 'relative'
            gsap.from(modalWindow, {
                scale: scaleEnabled ? 0.92 : 1,
                opacity: 0,
                duration: 0.35,
                ease: 'power2.out',
                onComplete: () => {
                    modalWindow.style.overflow = initialOverflow
                    if(!modal?.modalConfig?.noDrag){
                        modalDrag.setup(modalId, {
                            container: el.querySelector('.modal-window-container'),
                            modalWindow,
                            modal,
                        })
                    }
                    done()
                },
            })
        } else {
            done()
        }
        return
    }

    const originElement = modal.originElement
    const modalWindow = el.querySelector('.modal-window')
    const modalWindowContainer = el.querySelector('.modal-window-container')

    setupModalA11y(modalId, modalWindow)

    if(!modalWindow){
        done()
        return
    }

    const initialOverflow = modalWindow.style.overflow
    let enterCompleted = false
    let originSharedInlineOpacity = []
    const completeEnter = () => {
        if(enterCompleted) return
        enterCompleted = true
        removeActiveOriginSharedOpacityLayer(modalId)
        modalWindow.style.overflow = initialOverflow
        modalWindowContainer.style.overflow = ''
        // noDrag: el form del panel lo pide (el editor necesita el mouse);
        // se omite drag-to-close pero el resto (trap, Escape) sigue igual.
        if(!modal?.modalConfig?.noDrag){
            modalDrag.setup(modalId, { container: modalWindowContainer, modalWindow, modal })
        }
        // Login: liberar la altura medida al abrir para que la ventana crezca
        // con el contenido (ej. mensaje de error). Solo height/min/max: se
        // mantienen position/top/left/width → sin saltos. El container conserva
        // su top y crece hacia abajo; el scroll solo aparece si supera el
        // viewport (lo gobierna el CSS: max-height + overflow auto).
        if(modalWindow.classList.contains('login-modal-window')){
            modalWindowContainer.style.height = ''
            modalWindow.style.minWidth = ''
            modalWindow.style.minHeight = ''
            modalWindow.style.maxHeight = ''
        }
        done()
    }
    modalWindow.style.overflow = 'hidden'

    const sharedItemRelations = buildSharedItemRelations(originElement, modalWindow)
    const sharedItemPairs = flattenSharedItemPairs(sharedItemRelations)
    originSharedInlineOpacity = sharedItemPairs.map(pair => ({
        node: pair.originNode,
        opacity: pair.originNode.style.opacity,
    }))
    registerActiveOriginSharedOpacityLayer(modalId, originSharedInlineOpacity)
    modal.sharedItemRelations = sharedItemRelations
    modal.sharedItemPairs = sharedItemPairs
    modal.sharedItemRelationsByKey = sharedItemRelations.reduce((acc, relation) => {
        acc[relation.key] = {
            originNodes: relation.originNodes,
            modalNodes: relation.modalNodes,
        }
        return acc
    }, {})

    if(modal && modal.flipId){
        modalWindow.setAttribute('data-flip-id', modal.flipId)
        modalWindowContainer.setAttribute('data-flip-id', modal.flipId)
    }

    // container initial style from origin element
    const originElementState = Flip.getState(originElement)
    const originElementProps = modal.originElementProps ?? {
        borderRadius: window.getComputedStyle(originElement).borderRadius,
        background: window.getComputedStyle(originElement).background,
        boxShadow: window.getComputedStyle(originElement).boxShadow,
    }
    Object.assign(modalWindowContainer.style, {
        position: 'absolute',
        borderRadius: originElementProps.borderRadius,
        background: originElementProps.background,
        boxShadow: originElementProps.boxShadow,
        width: `${originElement.offsetWidth}px`,
        height: `${originElement.offsetHeight}px`,
        top: originElementState.elementStates[0].bounds.top + 'px',
        bottom: originElementState.elementStates[0].bounds.bottom + 'px',
        left: originElementState.elementStates[0].bounds.left + 'px',
        right: originElementState.elementStates[0].bounds.right + 'px',
    })
    
    
    const modalWindowContainerState = Flip.getState(originElement)

    modalWindowContainer.removeAttribute('style')
    Object.assign(modalWindowContainer.style, {
        background: originElementProps.background,
        borderRadius: originElementProps.borderRadius,
        boxShadow: originElementProps.boxShadow,
    })

    nextTick(() => {
        let sharedFlip = null

        if(modal?.modalConfig?.originWidth && originElement){
            modalWindow.style.width = 'auto'
            modalWindow.style.minWidth = `${originElement.offsetWidth}px`
        }

        const modalWindowState = Flip.getState(modalWindow)

        Object.assign(modalWindowContainer.style, {
            width: modalWindowState.elementStates[0].bounds.width + 'px',
            height: modalWindowState.elementStates[0].bounds.height + 'px',
            background: window.getComputedStyle(modalWindow).background,
            borderRadius: window.getComputedStyle(modalWindow).borderRadius,
        })

        Object.assign(modalWindow.style, {
            minWidth: modalWindowState.elementStates[0].bounds.width + 'px',
            minHeight: modalWindowState.elementStates[0].bounds.height + 'px',
            maxHeight:  modalWindowState.elementStates[0].bounds.height + 'px',
        })
  
        if(modal.modalConfig?.absolute){

            const screenWidth = window.innerWidth
            const screenHeight = window.innerHeight
            const modalOffset = Number.isFinite(modal.modalConfig?.offset) ? modal.modalConfig.offset : 16

            const originTop = originElementState.elementStates[0].bounds.top
            const originBottom = originElementState.elementStates[0].bounds.bottom
            const originLeft = originElementState.elementStates[0].bounds.left
            const originRight = originElementState.elementStates[0].bounds.right
            const originWidth = originRight - originLeft
            const originHeight = originBottom - originTop

            const modalBounds = modalWindowState.elementStates[0].bounds
            const modalWidth = modalBounds.width
            const modalHeight = modalBounds.height

            const rawPosition = modal.modalConfig?.position
            const normalizeX = (value) => {
                if(typeof value !== 'string') return null
                const normalized = value.trim().toLowerCase()
                if(normalized === 'left') return 'left'
                if(normalized === 'center') return 'center'
                if(normalized === 'right' || normalized === 'rght') return 'right'
                return null
            }
            const normalizeY = (value) => {
                if(typeof value !== 'string') return null
                const normalized = value.trim().toLowerCase()
                if(normalized === 'top') return 'top'
                if(normalized === 'center') return 'center'
                if(normalized === 'down' || normalized === 'bottom') return 'down'
                return null
            }
            const requestedX = normalizeX(rawPosition?.x)
            const requestedY = normalizeY(rawPosition?.y)
            const hasCustomPosition = Boolean(requestedX || requestedY)

            const existingClasses = el.className.split(' ')
            const hasNoBackdrop = existingClasses.includes('no-backdrop')

            const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

            let finalTop = null
            let finalBottom = null
            let finalLeft = null
            let finalRight = null
            let backdropClass = null

            if(hasCustomPosition){
                const resolvedX = requestedX ?? (originLeft < (screenWidth / 2) ? 'left' : 'right')
                const resolvedY = requestedY ?? (originTop < (screenHeight / 2) ? 'top' : 'down')

                let targetLeft = originLeft - modalOffset
                let targetTop = originTop - modalOffset

                if(resolvedX === 'center'){
                    targetLeft = originLeft + (originWidth / 2) - (modalWidth / 2)
                } else if(resolvedX === 'right'){
                    targetLeft = originRight + modalOffset - modalWidth
                }

                if(resolvedY === 'center'){
                    targetTop = originTop + (originHeight / 2) - (modalHeight / 2)
                } else if(resolvedY === 'down'){
                    targetTop = originBottom + modalOffset - modalHeight
                }

                const isMobile = screenWidth < 680
                const isViewportSizedModal =
                    (isMobile && modalWindow.classList.contains('increased')) ||
                    modalWindow.classList.contains('full-screen') ||
                    modalWidth >= (screenWidth - 2) ||
                    modalHeight >= (screenHeight - 2)

                const viewportPadding = isViewportSizedModal ? 0 : 8
                const maxLeft = Math.max(viewportPadding, screenWidth - modalWidth - viewportPadding)
                const maxTop = Math.max(viewportPadding, screenHeight - modalHeight - viewportPadding)

                Object.assign(modalWindowContainer.style, {
                    position: 'absolute',
                    top: `${Math.round(clamp(targetTop, viewportPadding, maxTop))}px`,
                    bottom: 'unset',
                    left: `${Math.round(clamp(targetLeft, viewportPadding, maxLeft))}px`,
                    right: 'unset',
                })
                modalWindowContainer.classList.add('modal-position-absolute')
                el.className = `modal-backdrop${hasNoBackdrop ? ' no-backdrop' : ''}`
            } else {
                if(originLeft < (screenWidth / 2)){
                    finalRight = "unset"
                    finalLeft = `${Math.round(originLeft - modalOffset)}px`
                    backdropClass = 'modal-justify-left'
                } else {
                    finalLeft = "unset"
                    finalRight = `${Math.round((screenWidth - originRight) - modalOffset)}px`
                    backdropClass = 'modal-justify-right'
                }

                if(originTop < (screenHeight / 2)){
                    finalBottom = "unset"
                    finalTop = `${Math.round(originTop - modalOffset)}px`
                    backdropClass = backdropClass ? `${backdropClass} modal-align-top` : 'modal-align-top'
                } else {
                    finalTop = "unset"
                    finalBottom = `${Math.round((screenHeight - originBottom) - modalOffset)}px`
                    backdropClass = backdropClass ? `${backdropClass} modal-align-bottom` : 'modal-align-bottom'
                }

                Object.assign(modalWindowContainer.style, {
                    top: finalTop,
                    bottom: finalBottom,
                    left: finalLeft,
                    right: finalRight,
                })
                modalWindowContainer.classList.add('modal-position-absolute')
                el.className = `modal-backdrop ${backdropClass}${hasNoBackdrop ? ' no-backdrop' : ''}`

                modalWindowContainer.getBoundingClientRect()
                const clampedRect = modalWindowContainer.getBoundingClientRect()
                Object.assign(modalWindowContainer.style, {
                    position: 'absolute',
                    top: `${clampedRect.top}px`,
                    bottom: 'unset',
                    left: `${clampedRect.left}px`,
                    right: 'unset',
                })
            }
        }

        // ─── LIQUID ANIMATION BRANCH ─────────────────────────────────────────
        function runLiquidEnter(){
            const containerToRect = modalWindowContainer.getBoundingClientRect()
            const modalWindowComputed = window.getComputedStyle(modalWindow)
            const originComputed = window.getComputedStyle(originElement)

            const toRadius = parseFloat(modalWindowComputed.borderRadius) || 0
            const toBackground = modalWindowComputed.background
            const toBoxShadow = modalWindowComputed.boxShadow
            const blobOriginColor = originComputed.backgroundColor
            const blobModalColor = modalWindowComputed.backgroundColor

            const fromBounds = originElementState.elementStates[0].bounds
            const fromWidth = originElement.offsetWidth
            const fromHeight = originElement.offsetHeight
            const fromRadius = parseFloat(originElementProps.borderRadius) || 0

            const isFullScreen = modalWindow.classList.contains('full-screen')
            const isIncreased = modalWindow.classList.contains('increased')
            const consistentRadius = modal?.modalConfig?.consistentRadius === true
            const separateBorderRadius = !consistentRadius
                && ((window.innerWidth < 680 && isIncreased) || isFullScreen)
            const rawIntensity = modal?.modalConfig?.radiusIntensity
            const radiusIntensity = (typeof rawIntensity === 'number'
                && Number.isFinite(rawIntensity) && rawIntensity > 0) ? rawIntensity : 1
            const radiusTransition = separateBorderRadius
                ? easing({ duration: 1.2 * radiusIntensity, ease: Easing.easeInOut })
                : easing({ duration: 0.7, ease: Easing.easeOut })

            const screenCenterX = window.innerWidth / 2
            const screenCenterY = window.innerHeight / 2
            const originCenterX = fromBounds.left + fromWidth / 2
            const originCenterY = fromBounds.top + fromHeight / 2
            const launchDirectionX = originCenterX < screenCenterX ? +1 : -1
            const launchDirectionY = originCenterY < screenCenterY ? +1 : -1

            const rawEnergy = modal?.modalConfig?.liquidAnimationEnergy
            const launchEnergy = (typeof rawEnergy === 'number'
                && Number.isFinite(rawEnergy) && rawEnergy >= 0) ? rawEnergy : 1
            const launchVelocity = 2400 * launchEnergy

            // ─── GOO LAYER ───────────────────────────────────────────────
            const gooOverlay = document.createElement('div')
            Object.assign(gooOverlay.style, {
                position: 'absolute',
                inset: '0',
                pointerEvents: 'none',
                filter: 'url(#liquidModalGoo)',
                willChange: 'filter',
            })

            const blobOrigin = document.createElement('div')
            Object.assign(blobOrigin.style, {
                position: 'absolute',
                top: fromBounds.top + 'px',
                left: fromBounds.left + 'px',
                width: fromWidth + 'px',
                height: fromHeight + 'px',
                borderRadius: fromRadius + 'px',
                background: blobOriginColor,
                pointerEvents: 'none',
            })

            const blobModal = document.createElement('div')
            Object.assign(blobModal.style, {
                position: 'absolute',
                top: fromBounds.top + 'px',
                left: fromBounds.left + 'px',
                width: fromWidth + 'px',
                height: fromHeight + 'px',
                borderRadius: fromRadius + 'px',
                background: blobOriginColor,
                pointerEvents: 'none',
                willChange: 'top, left, width, height, border-radius, background',
            })

            gooOverlay.appendChild(blobOrigin)
            gooOverlay.appendChild(blobModal)
            el.insertBefore(gooOverlay, el.firstChild)

            const gooController = {
                cleaned: false,
                cleanup(){
                    if(gooController.cleaned) return
                    gooController.cleaned = true
                    gooOverlay.remove()
                },
            }
            registerActiveLiquidGooLayer(modalId, gooController)

            Object.assign(modalWindowContainer.style, {
                position: 'absolute',
                top: fromBounds.top + 'px',
                left: fromBounds.left + 'px',
                right: 'unset',
                bottom: 'unset',
                width: fromWidth + 'px',
                height: fromHeight + 'px',
                borderRadius: fromRadius + 'px',
                background: originElementProps.background,
                boxShadow: originElementProps.boxShadow,
            })

            Object.assign(modalWindow.style, {
                transform: 'scale(2)',
                transformOrigin: 'center center',
                filter: 'blur(3px)',
                opacity: '0',
            })

            fadeBackdropIn(el)
            hideOriginForModal(modalId, modal)

            gsap.to(modalWindowContainer, {
                background: toBackground,
                boxShadow: toBoxShadow,
                duration: 0.4,
                delay: 0.15,
                ease: 'power2.out',
            })

            gsap.to(blobModal, {
                background: toBackground,
                duration: 0.4,
                delay: 0.15,
                ease: 'power2.out',
            })

            gsap.to(modalWindow, {
                opacity: 1,
                duration: 0.4,
                delay: 0.15,
                ease: 'power2.out',
            })

            gsap.to(blobOrigin, {
                opacity: 0,
                duration: 0.25,
                delay: 0.05,
                ease: 'power2.out',
            })

            const { animate, stop } = createMotion(
                {
                    top: fromBounds.top,
                    left: fromBounds.left,
                    width: fromWidth,
                    height: fromHeight,
                    radius: fromRadius,
                    contentScale: 2,
                    contentBlur: 3,
                },
                {
                    onChange: (key, value) => {
                        if(key === 'top'){
                            modalWindowContainer.style.top = value + 'px'
                            blobModal.style.top = value + 'px'
                        } else if(key === 'left'){
                            modalWindowContainer.style.left = value + 'px'
                            blobModal.style.left = value + 'px'
                        } else if(key === 'width'){
                            modalWindowContainer.style.width = value + 'px'
                            blobModal.style.width = value + 'px'
                        } else if(key === 'height'){
                            modalWindowContainer.style.height = value + 'px'
                            blobModal.style.height = value + 'px'
                        } else if(key === 'radius'){
                            modalWindowContainer.style.borderRadius = value + 'px'
                            blobModal.style.borderRadius = value + 'px'
                        } else if(key === 'contentScale') modalWindow.style.transform = `scale(${value})`
                        else if(key === 'contentBlur') modalWindow.style.filter = `blur(${value}px)`
                    },
                },
            )

            animate(
                {
                    top: containerToRect.top,
                    left: containerToRect.left,
                    width: containerToRect.width,
                    height: containerToRect.height,
                    radius: toRadius,
                    contentScale: 1,
                    contentBlur: 0,
                },
                {
                    top: spring({ stiffness: 144, damping: 14, velocity: launchVelocity, direction: launchDirectionY }),
                    left: spring({ stiffness: 144, damping: 14, velocity: launchVelocity, direction: launchDirectionX }),
                    width: easing({ duration: 0.3, ease: Easing.bezier(0.8, 0.3, 0.5, 0.8) }),
                    height: easing({ duration: 0.3, ease: Easing.bezier(0.8, 0.3, 0.5, 0.8) }),
                    radius: radiusTransition,
                    contentScale: easing({ duration: 0.3, ease: Easing.easeOut }),
                    contentBlur: easing({ duration: 0.3, ease: Easing.easeOut }),
                },
            )

            const motionController = {
                kill(){
                    stop()
                    gsap.killTweensOf([modalWindowContainer, modalWindow, blobModal, blobOrigin])
                },
            }
            registerActiveLiquidMotionLayer(modalId, motionController)

            const settleMs = Math.max(1100, Math.ceil((1.2 * radiusIntensity + 0.2) * 1000))
            const settleTimer = setTimeout(() => {
                stop()
                removeActiveLiquidMotionLayer(modalId)
                modalWindow.style.transform = ''
                modalWindow.style.transformOrigin = ''
                modalWindow.style.filter = ''
                modalWindow.style.opacity = ''
                removeActiveLiquidGooLayer(modalId)
                completeEnter()
            }, settleMs)

            const interruptLiquidEnter = () => {
                if(enterCompleted) return false

                const currentRect = modalWindowContainer.getBoundingClientRect()

                clearTimeout(settleTimer)
                removeActiveLiquidMotionLayer(modalId)
                removeActiveLiquidGooLayer(modalId)

                gsap.set(modalWindow, { clearProps: 'transform,transformOrigin,filter,opacity' })

                gsap.set(modalWindowContainer, { clearProps: 'transform' })
                Object.assign(modalWindowContainer.style, {
                    position: 'absolute',
                    top: containerToRect.top + 'px',
                    left: containerToRect.left + 'px',
                    right: 'unset',
                    bottom: 'unset',
                    width: containerToRect.width + 'px',
                    height: containerToRect.height + 'px',
                    borderRadius: toRadius + 'px',
                    background: toBackground,
                    boxShadow: toBoxShadow,
                })
                const restingRect = modalWindowContainer.getBoundingClientRect()

                const s = restingRect.width > 0 ? currentRect.width / restingRect.width : 1
                gsap.set(modalWindowContainer, {
                    x: (currentRect.left + currentRect.width / 2) - (restingRect.left + restingRect.width / 2),
                    y: (currentRect.top + currentRect.height / 2) - (restingRect.top + restingRect.height / 2),
                    scale: s,
                })

                gsap.set(el, { opacity: 1 })
                modalWindow.style.overflow = initialOverflow
                enterCompleted = true
                done()
                return true
            }

            if(!modal?.modalConfig?.noDrag){
                modalDrag.setup(modalId, { container: modalWindowContainer, modalWindow, modal, interrupt: interruptLiquidEnter })
            }
        }

        if(modal?.modalConfig?.liquidAnimation === true){
            runLiquidEnter()
            return
        }

        modalWindow.getBoundingClientRect()
        const { regular: regularPairs, split: splitPairsForOpen } = separateSplitPairs(sharedItemPairs)
        sharedFlip = prepareSharedFlipGhosts(regularPairs, modalId)
        const splitFlip = prepareSplitGhostsForOpen(splitPairsForOpen, modalId)

        const isFullScreen = modalWindow.classList.contains('full-screen')
        const isIncreased = modalWindow.classList.contains('increased')
        const consistentRadius = modal?.modalConfig?.consistentRadius === true
        const separateBorderRadius = !consistentRadius && ((window.innerWidth < 680 && isIncreased) || isFullScreen)
        const targetBorderRadius = window.getComputedStyle(modalWindow).borderRadius

        const restingInline = {
            width: modalWindowContainer.style.width,
            height: modalWindowContainer.style.height,
            top: modalWindowContainer.style.top,
            left: modalWindowContainer.style.left,
            right: modalWindowContainer.style.right,
            bottom: modalWindowContainer.style.bottom,
            borderRadius: modalWindowContainer.style.borderRadius || targetBorderRadius,
        }

        const containerFlip = Flip.from(modalWindowContainerState,{
            targets: modalWindowContainer,
            duration: 0.7,
            scale:false,
            absolute:false,
            ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
            onStart(){
                if(separateBorderRadius){
                    const { borderRadius, ...otherProps } = originElementProps
                    gsap.from(modalWindowContainer, {
                        duration: 0.3,
                        ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
                        ...otherProps
                    })
                } else {
                    // Móvil: transición del border-radius un poco más lenta.
                    const enterPropsDuration = window.innerWidth < 680 ? 1.3 : 0.3
                    gsap.from(modalWindowContainer, {
                        duration: enterPropsDuration,
                        ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
                        ...originElementProps
                    })
                }
            },
        })

        if(separateBorderRadius){
            const rawIntensity = modal?.modalConfig?.radiusIntensity
            const intensity = (typeof rawIntensity === 'number' && Number.isFinite(rawIntensity) && rawIntensity > 0) ? rawIntensity : 1
            containerFlip.fromTo(modalWindowContainer,
                { borderRadius: originElementProps.borderRadius },
                {
                    borderRadius: targetBorderRadius,
                    duration: 1.2 * intensity,
                    ease: "power2.inOut",
                },
                0
            )
        }
        const isMobileViewport = window.innerWidth < 680
        const hasMobileScale = typeof modal?.modalConfig?.mobileScale === 'boolean'
        const hasDesktopScale = typeof modal?.modalConfig?.desktopScale === 'boolean'
        const scaleValue = isMobileViewport
            ? (hasMobileScale ? modal.modalConfig.mobileScale : true)
            : (hasDesktopScale ? modal.modalConfig.desktopScale : true)
        Flip.from(originElementState, {
            targets: modalWindow,
            duration: 0.7,
            ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
            scale: scaleValue,
            absolute:false,
            onStart(){
                fadeBackdropIn(el)
                hideOriginForModal(modalId, modal)
                // Sin fundido de opacidad: la ventana nace opaca y el recorte
                // del container la revela a medida que crece. Antes el
                // opacity 0→1 hacía que la modal "apareciera" cuando ya
                // estaba agrandada, perdiendo la sensación de salir del botón.
                gsap.from(modalWindow, {
                    filter: 'blur(3px)',
                    duration: 0.7,
                    ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 ")
                })
            },
            onComplete(){
                if(!sharedFlip && !splitFlip){
                    completeEnter()
                }
            },
        })

        if(sharedFlip || splitFlip){
            sharedItemPairs.forEach(pair => {
                pair.originNode.style.opacity = '0'
            })
        }

        let sharedGroupsRemaining = (sharedFlip ? 1 : 0) + (splitFlip ? 1 : 0)
        const completeSharedGroup = () => {
            sharedGroupsRemaining--
            if(sharedGroupsRemaining <= 0) completeEnter()
        }

        if(sharedFlip){
            const sharedEase = CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 ")
            Flip.from(sharedFlip.state, {
                targets: sharedFlip.ghostNodes,
                duration: 0.7,
                scale: true,
                absolute: true,
                ease: sharedEase,
                onComplete(){
                    sharedFlip.cleanup()
                    completeSharedGroup()
                },
            })
        }

        if(splitFlip){
            const splitEase = CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 ")
            const splitTl = gsap.timeline({
                onComplete(){
                    activeSharedSplitLayers.delete(modalId)
                    splitFlip.cleanup()
                    completeSharedGroup()
                }
            })

            registerActiveSharedSplitLayer(modalId, { timeline: splitTl, cleanup: splitFlip.cleanup })

            if(splitFlip.entries.length){
                const entries = splitFlip.entries
                splitTl.from(entries.map(e => e.ghost), {
                    x: (i) => entries[i].fromX,
                    y: (i) => entries[i].fromY,
                    scale: (i) => entries[i].fromScale,
                    color: (i) => entries[i].originColor,
                    duration: 0.7,
                    ease: splitEase,
                    stagger: splitFlip.stagger,
                }, 0)
            }
        }

        const interruptEnter = () => {
            if(enterCompleted) return false

            const currentRect = modalWindowContainer.getBoundingClientRect()

            gsap.killTweensOf([modalWindowContainer, modalWindow])
            containerFlip?.kill?.()
            removeActiveSharedGhostLayer(modalId)
            removeActiveSharedSplitLayer(modalId)
            sharedFlip?.cleanup?.()
            splitFlip?.cleanup?.()
            removeActiveOriginSharedOpacityLayer(modalId)

            gsap.set(modalWindow, { clearProps: 'transform,filter,opacity' })

            gsap.set(modalWindowContainer, { clearProps: 'transform' })
            Object.assign(modalWindowContainer.style, restingInline)
            const restingRect = modalWindowContainer.getBoundingClientRect()

            const s = restingRect.width > 0 ? currentRect.width / restingRect.width : 1
            gsap.set(modalWindowContainer, {
                x: (currentRect.left + currentRect.width / 2) - (restingRect.left + restingRect.width / 2),
                y: (currentRect.top + currentRect.height / 2) - (restingRect.top + restingRect.height / 2),
                scale: s,
            })

            fadeBackdropIn(el, 0.15)
            modalWindow.style.overflow = initialOverflow
            enterCompleted = true
            done()
            return true
        }

        if(!modal?.modalConfig?.noDrag){
            modalDrag.setup(modalId, { container: modalWindowContainer, modalWindow, modal, interrupt: interruptEnter })
        }
    })
}

function onLeave(el, done){

    el.style.pointerEvents = 'none'

    const modalId = parseInt(el.dataset.modalId)
    const modal = modalStore.stack.find(m => m.id === modalId)
    const isLiquid = modal?.modalConfig?.liquidAnimation === true
    const isHideOrigin = modal?.modalConfig?.hideOrigin === true
    modalDrag.teardown(modalId)
    removeActiveLiquidMotionLayer(modalId)
    restoreActiveOriginHideLayerPointerEvents(modalId)
    if(isLiquid){
        // skip
    } else if(isHideOrigin && modal?.originElement){
        gsap.to(modal.originElement, {
            opacity: 1,
            duration: 0.3,
            delay: 0.2,
            ease: 'power2.out',
        })
        setTimeout(() => removeActiveOriginHideLayer(modalId), 500)
    } else {
        removeActiveOriginHideLayer(modalId)
    }
    removeActiveModalA11yLayer(modalId)
    removeActiveOriginSharedOpacityLayer(modalId)
    removeActiveSharedGhostLayer(modalId)
    removeActiveSharedSplitLayer(modalId)
    const modalWindow = el.querySelector('.modal-window')
    const modalWindowContainer = el.querySelector('.modal-window-container')

    if (!modal || !modal.originElement || !modalWindow) {
        gsap.to(el, {
            opacity: 0,
            duration: 0.2,
            ease: 'power2.in',
            onComplete: () => {
                modalStore.removeModal(modalId)
                done()
            }
        })
        return
    }

    const originElement = modal.originElement

    // ─── LIQUID ANIMATION BRANCH (close) ─────────────────────────────────
    if(modal?.modalConfig?.liquidAnimation ===  true){
        const containerCurrentRect = modalWindowContainer.getBoundingClientRect()
        const containerComputed = window.getComputedStyle(modalWindowContainer)
        const modalWindowComputed = window.getComputedStyle(modalWindow)
        const originComputed = window.getComputedStyle(originElement)
        const currentRadius = parseFloat(containerComputed.borderRadius) || 0
        const blobOriginColor = originComputed.backgroundColor
        const blobModalColor = modalWindowComputed.backgroundColor

        const originRectStart = originElement.getBoundingClientRect()
        const originElementProps = modal.originElementProps ?? {
            borderRadius: window.getComputedStyle(originElement).borderRadius,
            background: window.getComputedStyle(originElement).background,
            boxShadow: window.getComputedStyle(originElement).boxShadow,
        }

        const targetTop = originRectStart.top
        const targetLeft = originRectStart.left
        const targetWidth = originElement.offsetWidth
        const targetHeight = originElement.offsetHeight
        const targetRadius = parseFloat(originElementProps.borderRadius) || 0

        // ─── GOO LAYER (close) ────────────────────────────────────────────
        const gooOverlay = document.createElement('div')
        Object.assign(gooOverlay.style, {
            position: 'absolute',
            inset: '0',
            pointerEvents: 'none',
            filter: 'url(#liquidModalGoo)',
            willChange: 'filter',
        })

        const blobOrigin = document.createElement('div')
        Object.assign(blobOrigin.style, {
            position: 'absolute',
            top: targetTop + 'px',
            left: targetLeft + 'px',
            width: targetWidth + 'px',
            height: targetHeight + 'px',
            borderRadius: targetRadius + 'px',
            background: blobOriginColor,
            opacity: '0',
            pointerEvents: 'none',
        })

        const blobModal = document.createElement('div')
        Object.assign(blobModal.style, {
            position: 'absolute',
            top: containerCurrentRect.top + 'px',
            left: containerCurrentRect.left + 'px',
            width: containerCurrentRect.width + 'px',
            height: containerCurrentRect.height + 'px',
            borderRadius: currentRadius + 'px',
            background: blobModalColor,
            pointerEvents: 'none',
            willChange: 'top, left, width, height, border-radius',
        })

        gooOverlay.appendChild(blobOrigin)
        gooOverlay.appendChild(blobModal)
        el.insertBefore(gooOverlay, el.firstChild)

        const gooController = {
            cleaned: false,
            cleanup(){
                if(gooController.cleaned) return
                gooController.cleaned = true
                gooOverlay.remove()
            },
        }
        registerActiveLiquidGooLayer(modalId, gooController)

        Object.assign(modalWindowContainer.style, {
            position: 'absolute',
            top: containerCurrentRect.top + 'px',
            left: containerCurrentRect.left + 'px',
            right: 'unset',
            bottom: 'unset',
            width: containerCurrentRect.width + 'px',
            height: containerCurrentRect.height + 'px',
            borderRadius: currentRadius + 'px',
        })
        gsap.set(modalWindowContainer, { x: 0, y: 0 })

        const dragContentScale = Number(gsap.getProperty(modalWindow, 'scaleX')) || 1
        Object.assign(modalWindow.style, {
            transform: `scale(${dragContentScale})`,
            transformOrigin: dragContentScale === 1 ? 'center center' : '0 0',
            filter: 'blur(0px)',
            opacity: '1',
        })

        gsap.to(blobOrigin, {
            opacity: 1,
            duration: 0.3,
            delay: 0.15,
            ease: 'power2.in',
        })

        gsap.to(modalWindowContainer, {
            background: originElementProps.background,
            boxShadow: originElementProps.boxShadow,
            duration: 0.3,
            ease: 'power2.out',
        })

        gsap.to(blobModal, {
            background: originElementProps.background,
            duration: 0.3,
            ease: 'power2.out',
        })

        const { animate: animateClose, stop: stopClose } = createMotion(
            {
                top: containerCurrentRect.top,
                left: containerCurrentRect.left,
                width: containerCurrentRect.width,
                height: containerCurrentRect.height,
                radius: currentRadius,
                contentScale: dragContentScale,
                contentBlur: 0,
                contentOpacity: 1,
            },
            {
                onChange: (key, value) => {
                    if(key === 'top'){
                        modalWindowContainer.style.top = value + 'px'
                        blobModal.style.top = value + 'px'
                    } else if(key === 'left'){
                        modalWindowContainer.style.left = value + 'px'
                        blobModal.style.left = value + 'px'
                    } else if(key === 'width'){
                        modalWindowContainer.style.width = value + 'px'
                        blobModal.style.width = value + 'px'
                    } else if(key === 'height'){
                        modalWindowContainer.style.height = value + 'px'
                        blobModal.style.height = value + 'px'
                    } else if(key === 'radius'){
                        modalWindowContainer.style.borderRadius = value + 'px'
                        blobModal.style.borderRadius = value + 'px'
                    } else if(key === 'contentScale') modalWindow.style.transform = `scale(${value})`
                    else if(key === 'contentBlur') modalWindow.style.filter = `blur(${value}px)`
                    else if(key === 'contentOpacity') modalWindow.style.opacity = String(value)
                },
            },
        )

        animateClose(
            {
                top: targetTop,
                left: targetLeft,
                width: targetWidth,
                height: targetHeight,
                radius: targetRadius,
                contentScale: 2,
                contentBlur: 3,
                contentOpacity: 0,
            },
            {
                top: spring({ stiffness: 130, damping: 18 }),
                left: spring({ stiffness: 130, damping: 18 }),
                width: easing({ duration: 0.25, ease: Easing.easeOut }),
                height: easing({ duration: 0.25, ease: Easing.easeOut }),
                radius: easing({ duration: 0.25, ease: Easing.easeOut }),
                contentScale: easing({ duration: 0.3, ease: Easing.easeOut }),
                contentBlur: easing({ duration: 0.3, ease: Easing.easeOut }),
                contentOpacity: spring({ stiffness: 137, damping: 20 }),
            },
        )

        gsap.to(el, {
            opacity: 0,
            duration: 0.5,
            ease: 'power3.in',
        })

        gsap.to(originElement, {
            opacity: 1,
            duration: 0.3,
            delay: 0.2,
            ease: 'power2.out',
        })

        setTimeout(() => {
            stopClose()
            removeActiveLiquidGooLayer(modalId)
            removeActiveOriginHideLayer(modalId)
            modalStore.removeModal(modalId)
            done()
        }, 1100)
        return
    }

    const flipState = Flip.getState(originElement)
    const originRectStart = originElement.getBoundingClientRect()
    const sharedItemRelations = buildSharedItemRelations(originElement, modalWindow)
    const sharedItemPairs = flattenSharedItemPairs(sharedItemRelations)
    const { regular: regularPairsClose, split: splitPairsForClose } = separateSplitPairs(sharedItemPairs)
    const dragContentScale = Number(gsap.getProperty(modalWindow, 'scaleX')) || 1
    const sharedFlip = prepareSharedFlipGhostsForClose(regularPairsClose, modalId)
    const splitFlipClose = prepareSplitGhostsForClose(splitPairsForClose, modalId, dragContentScale)
    const modalSharedInlineOpacity = sharedItemPairs.map(pair => ({
        node: pair.modalNode,
        opacity: pair.modalNode.style.opacity,
    }))

    if(sharedFlip || splitFlipClose){
        sharedItemPairs.forEach(pair => {
            pair.modalNode.style.opacity = '0'
        })
    }

    const originElementProps = modal.originElementProps ?? {
        borderRadius: window.getComputedStyle(originElement).borderRadius,
        background: window.getComputedStyle(originElement).background,
        boxShadow: window.getComputedStyle(originElement).boxShadow,
    }

    let closeRafId = 0
    let lastCloseDeltaX = 0
    let lastCloseDeltaY = 0
    let hasAppliedCloseTransform = false
    const syncCloseOffset = () => {
        closeRafId = 0
        const currentOriginRect = originElement.getBoundingClientRect()
        const deltaX = currentOriginRect.left - originRectStart.left
        const deltaY = currentOriginRect.top - originRectStart.top

        const movedEnough =
            Math.abs(deltaX - lastCloseDeltaX) >= SCROLL_COMPENSATION_EPSILON ||
            Math.abs(deltaY - lastCloseDeltaY) >= SCROLL_COMPENSATION_EPSILON

        if(!movedEnough) return

        const isNeutral =
            Math.abs(deltaX) < SCROLL_COMPENSATION_EPSILON &&
            Math.abs(deltaY) < SCROLL_COMPENSATION_EPSILON

        if(isNeutral){
            if(hasAppliedCloseTransform){
                el.style.transform = ''
                hasAppliedCloseTransform = false
            }
            return
        }

        el.style.transform = `translate(${deltaX}px, ${deltaY}px)`
        hasAppliedCloseTransform = true
        lastCloseDeltaX = deltaX
        lastCloseDeltaY = deltaY
    }
    const requestCloseSync = () => {
        if(closeRafId) return
        closeRafId = requestAnimationFrame(syncCloseOffset)
    }
    const cleanupCloseSync = () => {
        document.removeEventListener('scroll', requestCloseSync, true)
        window.removeEventListener('resize', requestCloseSync)
        if(closeRafId){
            cancelAnimationFrame(closeRafId)
            closeRafId = 0
        }
        el.style.transform = ''
    }

    document.addEventListener('scroll', requestCloseSync, { capture: true, passive: true })
    window.addEventListener('resize', requestCloseSync, { passive: true })

    let pending = 1 + (sharedFlip ? 1 : 0) + (splitFlipClose ? 1 : 0)
    const completeOne = () => {
        pending -= 1
        if(pending <= 0){
            cleanupCloseSync()
            modalSharedInlineOpacity.forEach(entry => {
                entry.node.style.opacity = entry.opacity
            })
            modalStore.removeModal(modalId)
            done()
        }
    }

    Flip.to(flipState, {
        targets: modalWindowContainer,
        duration: 0.5,
        ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
        scale: false,
        absolute:false,
    })

    // La ventana blanca debe seguir EXACTAMENTE la forma del container azul.
    // Su caja está congelada y se escala de forma no uniforme (scaleX != scaleY)
    // al aterrizar sobre el botón, así que un radio fijo se renderiza elíptico
    // y se ve más ovalado. Se calcula el radio elíptico en espacio local
    // (target / scale) para que en cada frame coincida con el del container.
    const syncWindowRadius = () => {
        const containerRadius = parseFloat(window.getComputedStyle(modalWindowContainer).borderRadius) || 0
        const sx = Number(gsap.getProperty(modalWindow, 'scaleX')) || 1
        const sy = Number(gsap.getProperty(modalWindow, 'scaleY')) || 1
        const rx = sx > 0.001 ? containerRadius / sx : containerRadius
        const ry = sy > 0.001 ? containerRadius / sy : containerRadius
        modalWindow.style.borderRadius = `${rx}px / ${ry}px`
    }

    gsap.to(modalWindowContainer, {
        background: originElementProps.background,
        borderRadius: originElementProps.borderRadius,
        boxShadow: originElementProps.boxShadow,
        duration: 0.5,
        ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
        onUpdate: syncWindowRadius,
    })

    // La ventana escala con el container (caja congelada + factores exactos,
    // mismo easing): viajan pegados y aterrizan sobre el botón. Nada de
    // coordenadas absolutas: el marco se mueve con el container y el viaje
    // se duplicaba (el contenido salía disparado a otro lado).
    const winRect = modalWindow.getBoundingClientRect()
    const orgRect = originElement.getBoundingClientRect()
    if (winRect.width > 2 && winRect.height > 2 && orgRect.width > 2 && orgRect.height > 2) {
        modalWindow.style.width = winRect.width + 'px'
        modalWindow.style.height = winRect.height + 'px'
        gsap.to(modalWindow, {
            scaleX: orgRect.width / winRect.width,
            scaleY: orgRect.height / winRect.height,
            transformOrigin: '0 0',
            duration: 0.5,
            ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
            onUpdate: syncWindowRadius,
        })
    }
    syncWindowRadius()
    gsap.to(modalWindow, {
        duration: 0.5,
        ease: CustomEase.create("easeName", ".37,.35,0,1"),
                filter: 'blur(3px)',
    })
    gsap.to(modalWindow, {
        opacity: 0,
        duration: 0.5,
        ease: CustomEase.create("easeName", ".56,.27,0,1"),
        onComplete: completeOne,
    })

    if(sharedFlip){
        Flip.from(sharedFlip.state, {
            targets: sharedFlip.ghostNodes,
            duration: 0.5,
            scale: true,
            absolute: true,
            ease: CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 "),
            onComplete(){
                sharedFlip.cleanup()
                completeOne()
            },
        })
    }

    if(splitFlipClose){
        const splitCloseEase = CustomEase.create("custom", "M0,0 C0.308,0.19 0.107,0.633 0.288,0.866 0.382,0.987 0.656,1 1,1 ")
        const splitCloseTl = gsap.timeline({
            onComplete(){
                activeSharedSplitLayers.delete(modalId)
                splitFlipClose.cleanup()
                completeOne()
            }
        })

        registerActiveSharedSplitLayer(modalId, { timeline: splitCloseTl, cleanup: splitFlipClose.cleanup })

        if(splitFlipClose.entries.length){
            const entries = splitFlipClose.entries
            splitCloseTl.from(entries.map(e => e.ghost), {
                x: (i) => entries[i].fromX,
                y: (i) => entries[i].fromY,
                scale: (i) => entries[i].fromScale,
                color: (i) => entries[i].modalColor,
                duration: 0.5,
                ease: splitCloseEase,
                stagger: splitFlipClose.stagger,
            }, 0)
        }
    }

    gsap.to(el, {
        opacity: 0,
        duration: 0.5,
        ease: "power3.in",
    })
}

function onBackdropClick(modalId){
    if(!modalId) return
    const modal = modalStore.stack.find(m => m.id === modalId)
    if(modal?.modalConfig?.noDismiss) return
    modalStore.close(modalId)
}

</script>
<template>
    <teleport to="body">

        <!--         <svg class="liquid-goo-defs" aria-hidden="true">
            <defs>
                <filter id="liquidModalGoo" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="20" />
                    <feColorMatrix
                        type="matrix"
                        values="1 0 0 0 0
                                0 1 0 0 0
                                0 0 1 0 0
                                0 0 0 19 -9"
                    />
                </filter>
            </defs>
        </svg> -->

        <TransitionGroup
            v-on:before-enter="onBeforeEnter"
            v-on:enter="onEnter"
            v-on:leave="onLeave"
            v-bind:css="false"
            >
            
                <div
                    v-for="(modal, index) in modalStore.stack.filter(m => !m.closing)"
                    v-bind:key="modal.id"
                    v-bind:data-modal-id="modal.id"

                    v-bind:style="{ zIndex: 1000 + index }"
                    v-on:click="onBackdropClick(modal.id)"
                    v-bind:class="['modal-backdrop', 'host-backdrop', { 'no-backdrop': modal.modalConfig?.noBackdrop }]"
                    >

                    <div class="modal-window-container">

                        <div
                            class="modal-window"
                            v-bind:class="[modal.size, { 'no-styles': modal.modalConfig?.noStyle }]"
                            role="dialog"
                            aria-modal="true"
                            v-on:click.stop
                            >
                            
                            <component 
                                v-bind:is="modal.component"
                                v-bind="modal.props"
                                v-on:close="modalStore.close(modal.id)"
                                v-on:closeAll="modalStore.closeAll()"
                            />

                        </div>

                    </div>

                </div>
        

        </TransitionGroup>

    </teleport>
</template>
