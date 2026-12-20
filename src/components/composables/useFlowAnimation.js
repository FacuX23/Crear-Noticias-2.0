/**
 * useFlowAnimation
 * 
 * Reusable GSAP-based staggered animation for children of any container.
 * Inspired by the vanilla flowChilds/flowChildsOut pattern but powered by GSAP
 * with blur + translate + opacity for a polished feel.
 * 
 * Usage (standalone functions):
 *   import { flowIn, flowOut, flowTransition } from '@/composables/useFlowAnimation'
 * 
 *   flowIn(containerEl)                          // animate children in
 *   flowIn(containerEl, { duration: 0.3 })       // custom duration
 *   await flowOut(containerEl)                    // animate children out (returns Promise)
 *   flowTransition(fromEl, toEl)                  // out → in sequence
 * 
 * Usage (Vue step-wizard composable):
 *   const { step, stepRefs, transitionStep, flowInStep } = useStepFlow(totalSteps)
 * 
 *   // In template: ref="stepRefs[1]"  ...  v-show="step === 1"
 *   // On button:   @click="transitionStep(2)"
 *   // On mount:    onMounted(() => flowInStep(1))
 */

import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { ref, nextTick } from 'vue'

// Register plugin once
gsap.registerPlugin(CustomEase)
CustomEase.create('flowSoft', 'M0,0 C0.25,0.1 0.25,1 1,1')

const EASE_STYLES = {
    1: 'flowSoft',
    2: 'elastic.out(1, 1)',
}

const DEFAULTS = {
    duration: 0.5,
    stagger:  0.05,
    easeStyle: 1,
    y:        20,
    blur:     16,
    animationStyle: 1,
}

export function flowIn(container, opts = {}) {
    const {
        duration,
        stagger,
        ease,
        easeStyle,
        y,
        blur,
        target,
        animationStyle,
        startScale = 0.9,
        reverse = false,
        delay = 0,
    } = { ...DEFAULTS, ...opts }

    const elements = target
        ? Array.from(container.querySelectorAll(target))
        : Array.from(container.children)

    if (animationStyle === 2) {
        elements.forEach(el => {
            if (getComputedStyle(el).display === 'inline') {
                el.style.display = 'inline-block'
            }
        })
    }

    const actualStagger = reverse ? -stagger : stagger
    const resolvedEase = ease ?? EASE_STYLES[easeStyle] ?? EASE_STYLES[1]

    const fromVars =
        animationStyle === 2
            ? { scale: startScale, opacity: 0, filter: `blur(${blur}px)` }
            : { y: -y, opacity: 0, filter: `blur(${blur}px)` }

    const toVars =
        animationStyle === 2
            ? { scale: 1, opacity: 1, filter: 'blur(0px)', duration, ease: resolvedEase, stagger: actualStagger, delay }
            : { y: 0, opacity: 1, filter: 'blur(0px)', duration, ease: resolvedEase, stagger: actualStagger, delay }

    return gsap.fromTo(elements, fromVars, toVars)
}

export function flowOut(container, opts = {}) {
    const { duration, stagger, ease, easeStyle, y, blur, target, animationStyle, startScale = 0.9 } = { ...DEFAULTS, ...opts }

    const elements = target
        ? Array.from(container.querySelectorAll(target))
        : Array.from(container.children)

    const resolvedEase = ease ?? EASE_STYLES[easeStyle] ?? EASE_STYLES[1]

    const toVars = animationStyle === 2
        ? { scale: startScale, opacity: 0, filter: `blur(${blur}px)` }
        : { y, opacity: 0, filter: `blur(${blur}px)` }

    return new Promise(resolve => {
        gsap.to(elements, {
            ...toVars,
            duration, ease: resolvedEase, stagger,
            onComplete: resolve
        })
    })
}

export async function flowTransition(fromContainer, toContainer, opts = {}) {
    await flowOut(fromContainer, opts)
    return flowIn(toContainer, opts)
}

let _flowKeyframesInjected = false
const _activeFlowCleanups = new WeakMap()
const FLOW_DURATION_MS = 500
function ensureFlowKeyframes() {
    if (_flowKeyframesInjected || typeof document === 'undefined') return
    _flowKeyframesInjected = true
    const style = document.createElement('style')
    style.id = 'mm-flow-in-keyframes'
    style.textContent =
        '@keyframes mm-flow-in{from{opacity:0;filter:blur(16px);transform:translateY(-20px)}' +
        'to{opacity:1;filter:blur(0);transform:translateY(0)}}' +
        '.mm-flow-in{animation:mm-flow-in .5s ease both}' +
        '.mm-flow-in-2{animation:mm-flow-in .5s cubic-bezier(.6,.6,.12,1.26) both}'
    document.head.appendChild(style)
}

export function flowChilds(parent, { betweenDelay = 0.05, delay = 0, variant = '', target = false } = {}) {
    ensureFlowKeyframes()
    const cls = `mm-flow-in${variant}`
    const candidates = target ? parent.querySelectorAll(target) : parent.children
    const elements = Array.from(candidates).filter((el) =>
        el.isConnected
        && getComputedStyle(el).display !== 'none'
        && el.getClientRects().length > 0,
    )

    elements.forEach((el, i) => {
        _activeFlowCleanups.get(el)?.()
        el.classList.remove('mm-flow-in', 'mm-flow-in-2')
        el.style.opacity = ''
        el.style.animationDelay = ''
        void el.offsetWidth

        let finished = false
        let fallbackTimer = 0
        const cleanup = (event = null) => {
            if (event && event.target !== el) return
            if (finished) return
            finished = true
            clearTimeout(fallbackTimer)
            el.removeEventListener('animationend', cleanup)
            el.removeEventListener('animationcancel', cleanup)
            el.classList.remove(cls)
            el.style.opacity = ''
            el.style.animationDelay = ''
            _activeFlowCleanups.delete(el)
        }

        _activeFlowCleanups.set(el, cleanup)
        el.addEventListener('animationend', cleanup)
        el.addEventListener('animationcancel', cleanup)
        el.style.animationDelay = `${delay + i * betweenDelay}s`
        el.classList.add(cls)

        fallbackTimer = window.setTimeout(
            cleanup,
            FLOW_DURATION_MS + (delay + i * betweenDelay) * 1000 + 120,
        )
    })
}

export function useStepFlow(totalSteps, opts = {}) {
    const step = ref(1)
    const stepRefs = reactive_refs(totalSteps)

    function transitionStep(to) {
        const fromEl = stepRefs[step.value]
        if (!fromEl) return

        flowOut(fromEl, opts).then(() => {
            step.value = to
            nextTick(() => {
                const toEl = stepRefs[to]
                if (toEl) flowIn(toEl, opts)
            })
        })
    }

    function flowInStep(n) {
        const el = stepRefs[n]
        if (el) flowIn(el, opts)
    }

    return { step, stepRefs, transitionStep, flowInStep }
}

function reactive_refs(count) {
    const refs = {}
    for (let i = 1; i <= count; i++) refs[i] = null
    return refs
}