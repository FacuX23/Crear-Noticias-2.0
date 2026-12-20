/**
 * useLiquidMotion
 *
 * Mini motor de springs + easings físicamente fiel al integrador de
 * @liquid-dom/react (packages/react/src/animation.ts).
 *
 *   - spring({ stiffness, damping, mass, velocity, restSpeed, restDelta })
 *     Euler semi-implícito con sub-step de 1/60s para springs muy rígidos.
 *     `velocity` inicial firmada por Math.sign(target - current).
 *
 *   - easing({ duration, ease })
 *     Tween clásico con curva. Easing.bezier(x1,y1,x2,y2) invierte x→t por
 *     Newton-Raphson (8 iter) + fallback bisección (16 iter).
 *
 *   - useLiquidMotion(initial, { timeScale })
 *     Devuelve { state, animate }. `state` es reactivo, `animate(targets,
 *     transitions)` arranca/retargets animaciones canal por canal.
 *
 * El loop comparte un único requestAnimationFrame para todos los canales
 * activos del proceso. Cada canal se desuscribe al asentarse.
 */

import { reactive, onBeforeUnmount } from 'vue'

// ─── Easings ──────────────────────────────────────────────────────────────

function clamp01(v) {
    if (!Number.isFinite(v)) return 0
    return Math.min(1, Math.max(0, v))
}

function cubicBezierCoordinate(t, p1, p2) {
    const inv = 1 - t
    return 3 * inv * inv * t * p1 + 3 * inv * t * t * p2 + t * t * t
}

function cubicBezierDerivative(t, p1, p2) {
    const inv = 1 - t
    return 3 * inv * inv * p1 + 6 * inv * t * (p2 - p1) + 3 * t * t * (1 - p2)
}

export const Easing = {
    linear: (t) => t,
    easeIn: (t) => t * t,
    easeOut: (t) => 1 - (1 - t) * (1 - t),
    easeInOut: (t) =>
        t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) * (-2 * t + 2)) / 2,
    bezier: (x1, y1, x2, y2) => {
        const cx1 = clamp01(x1)
        const cx2 = clamp01(x2)
        return (progress) => {
            const x = clamp01(progress)
            if (x === 0 || x === 1) return x

            let t = x
            let solved = false
            for (let i = 0; i < 8; i += 1) {
                const cx = cubicBezierCoordinate(t, cx1, cx2) - x
                const d = cubicBezierDerivative(t, cx1, cx2)
                if (Math.abs(cx) < 1e-6) { solved = true; break }
                if (Math.abs(d) < 1e-6) break
                const nt = t - cx / d
                if (nt < 0 || nt > 1) break
                t = nt
            }

            if (!solved) {
                let lo = 0
                let hi = 1
                t = x
                for (let i = 0; i < 16; i += 1) {
                    const cx = cubicBezierCoordinate(t, cx1, cx2)
                    if (Math.abs(cx - x) < 1e-6) break
                    if (cx < x) lo = t
                    else hi = t
                    t = (lo + hi) / 2
                }
            }

            return cubicBezierCoordinate(t, y1, y2)
        }
    },
}

// ─── Transition factories ─────────────────────────────────────────────────

export function spring(opts = {}) {
    return {
        type: 'spring',
        stiffness: 300,
        damping: 30,
        mass: 1,
        velocity: 0,
        restSpeed: 0.01,
        restDelta: 0.01,
        ...opts,
    }
}

export function easing(opts = {}) {
    return {
        type: 'easing',
        duration: 0.25,
        ease: Easing.easeInOut,
        ...opts,
    }
}

// ─── Channel: una propiedad animada ───────────────────────────────────────

class Channel {
    constructor(value) {
        this.current = value
        this.origin = value
        this.target = value
        this.velocity = 0
        this.elapsed = 0
        this.config = null
        this.active = false
        this.onChange = null
    }

    setTarget(target, config) {
        if (target === this.current && (!config || !this.active)) {
            this.target = target
            this.active = false
            return
        }

        if (!config) {
            this.current = target
            this.target = target
            this.origin = target
            this.velocity = 0
            this.elapsed = 0
            this.active = false
            this.onChange?.(this.current)
            return
        }

        if (config.type === 'spring') {
            const v = config.velocity || 0
            if (v !== 0) {
                const sign = config.direction !== undefined
                    ? Math.sign(config.direction)
                    : Math.sign(target - this.current)
                this.velocity = Math.abs(v) * sign
            }
            this.target = target
            this.config = config
            this.active = true
        } else {
            this.origin = this.current
            this.target = target
            this.velocity = 0
            this.elapsed = 0
            this.config = config
            this.active = this.target !== this.current
            if (!this.active) this.onChange?.(this.current)
        }
    }

    step(dtSeconds) {
        if (!this.active) return false
        const c = this.config

        if (c.type === 'spring') {
            const subDt = Math.min(0.064, dtSeconds)
            const steps = Math.max(1, Math.ceil(subDt / (1 / 60)))
            const stepDt = subDt / steps
            for (let i = 0; i < steps; i += 1) {
                const disp = this.current - this.target
                const springForce = -c.stiffness * disp
                const dampingForce = -c.damping * this.velocity
                const accel = (springForce + dampingForce) / c.mass
                this.velocity += accel * stepDt
                this.current += this.velocity * stepDt
            }
            if (
                Math.abs(this.velocity) <= c.restSpeed
                && Math.abs(this.target - this.current) <= c.restDelta
            ) {
                this.current = this.target
                this.velocity = 0
                this.active = false
                this.onChange?.(this.current)
                return true
            }
        } else {
            this.elapsed += dtSeconds
            const progress = clamp01(this.elapsed / c.duration)
            const eased = c.ease(progress)
            this.current = this.origin + (this.target - this.origin) * eased
            if (progress >= 1) {
                this.current = this.target
                this.active = false
                this.onChange?.(this.current)
                return true
            }
        }

        this.onChange?.(this.current)
        return false
    }
}

// ─── Loop singleton ───────────────────────────────────────────────────────

class MotionLoop {
    constructor() {
        this.channels = new Set()
        this.timeScaleRefs = new WeakMap()
        this.lastTime = 0
        this.frameId = 0
    }

    add(channel, timeScaleFn) {
        this.channels.add(channel)
        if (timeScaleFn) this.timeScaleRefs.set(channel, timeScaleFn)
        this.kick()
    }

    remove(channel) {
        this.channels.delete(channel)
    }

    kick() {
        if (this.frameId) return
        this.lastTime = performance.now()
        this.frameId = requestAnimationFrame(this.tick)
    }

    tick = (now) => {
        const frameDt = Math.max(0, (now - this.lastTime) / 1000)
        this.lastTime = now

        for (const ch of [...this.channels]) {
            const ts = this.timeScaleRefs.get(ch)
            const scale = ts ? ts() : 1
            const dt = frameDt * (Number.isFinite(scale) && scale > 0 ? scale : 1)
            ch.step(dt)
            if (!ch.active) {
                this.channels.delete(ch)
                this.timeScaleRefs.delete(ch)
            }
        }

        if (this.channels.size > 0) {
            this.frameId = requestAnimationFrame(this.tick)
        } else {
            this.frameId = 0
        }
    }
}

const globalLoop = new MotionLoop()

// ─── API imperativa ───────────────────────────────────────────────────────

/**
 * Versión imperativa: no requiere Vue reactivity. `state` es un plain object
 * actualizado en cada frame; usa `onChange` para sincronizar manualmente.
 *
 * @param {Record<string, number>} initial
 * @param {object} [opts]
 * @param {() => number} [opts.timeScale]
 * @param {(key: string, value: number) => void} [opts.onChange]
 * @returns {{ state, animate, stop }}
 */
export function createMotion(initial, opts = {}) {
    const timeScaleFn = opts.timeScale ?? (() => 1)
    const onChange = opts.onChange ?? (() => {})
    const state = { ...initial }
    const channels = {}

    for (const key of Object.keys(initial)) {
        const ch = new Channel(initial[key])
        ch.onChange = (v) => {
            state[key] = v
            onChange(key, v)
        }
        channels[key] = ch
    }

    function animate(targets, transitions = {}) {
        for (const [key, value] of Object.entries(targets)) {
            const ch = channels[key]
            if (!ch) continue
            const tr = transitions[key] ?? transitions.default ?? null
            ch.setTarget(value, tr)
            if (ch.active) globalLoop.add(ch, timeScaleFn)
        }
    }

    function stop() {
        for (const ch of Object.values(channels)) {
            globalLoop.remove(ch)
            ch.active = false
        }
    }

    return { state, animate, stop }
}

// ─── Public composable (Vue reactive wrapper) ─────────────────────────────

/**
 * @param {Record<string, number>} initial
 * @param {object} [opts]
 * @param {() => number} [opts.timeScale]
 * @returns {{ state: Record<string, number>, animate: (targets, transitions?) => void }}
 */
export function useLiquidMotion(initial, opts = {}) {
    const reactiveState = reactive({ ...initial })
    const motion = createMotion(initial, {
        timeScale: opts.timeScale,
        onChange: (key, value) => { reactiveState[key] = value },
    })

    onBeforeUnmount(() => motion.stop())

    return { state: reactiveState, animate: motion.animate }
}