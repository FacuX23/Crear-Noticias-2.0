<script setup>
// Selector de hora para inputHora: dial de 12 horas con AM/PM.
// Geometría tomada del dial-wrapper.vue (viewBox 0 0 240 240, centro 120,120):
//   - Cara: r=112
//   - Ticks: 60. Los de hora (12) de r=104 a r=110; los menores de r=106 a r=110
//   - Números de hora (1-12): r=96, zona táctil r=16
//   - Números de minuto (00..55): r=60, zona táctil r=14
//   - Manecilla: línea de r=0 a r=60 con punta r=15, y punto central r=3.5
// Las coordenadas se calculan en vez de copiarse del HTML: el archivo traía
// ~14KB de números fijos y es mucho más seguro derivarlos de los radios.
import { ref, computed, watch, onMounted } from 'vue'
import gsap from 'gsap'

const props = defineProps({
  // 'HH:MM' en 24h (es lo que espera la API) o '' si no hay hora.
  value: { type: String, default: '' },
})

const emit = defineEmits(['close', 'select'])

// ── Geometría del dial ──────────────────────────────────────────────────────
const CX = 120
const CY = 120
const R_HOUR_NUM = 96
const R_MIN_NUM = 60
// Ticks del borde: los de hora son largos (104→110) y los de minuto cortos
// (106→110), igual que el dial original.
const R_TICK_HOUR_IN = 104
const R_TICK_HOUR_OUT = 110
const R_TICK_MINOR_IN = 106
const R_TICK_MINOR_OUT = 110
const R_HAND = 60
const R_HAND_TIP = 15

// La manecilla cambia de largo según el anillo activo: en modo hora tiene que
// alcanzar los números de hora (r=96) y en modo minuto los de minuto (r=60).
// Con un largo fijo la punta quedaba siempre en el anillo interior y al
// seleccionar la hora no llegaba a los números de arriba.
const R_HAND_HOUR = 96
const R_HAND_MIN = 60

// 0° en las 12, en sentido horario.
function polar(angleDeg, radius) {
    const a = (angleDeg * Math.PI) / 180
    return {
        x: CX + radius * Math.sin(a),
        y: CY - radius * Math.cos(a),
    }
}

const fmt = (n) => Math.round(n * 100) / 100

// 60 ticks: cada 5 (12 en total) es tick de hora.
const ticks = computed(() => Array.from({ length: 60 }, (_, i) => {
    const isHour = i % 5 === 0
    const outer = polar(i * 6, isHour ? R_TICK_HOUR_OUT : R_TICK_MINOR_OUT)
    const inner = polar(i * 6, isHour ? R_TICK_HOUR_IN : R_TICK_MINOR_IN)
    return {
        key: i,
        isHour,
        x1: fmt(inner.x), y1: fmt(inner.y),
        x2: fmt(outer.x), y2: fmt(outer.y),
    }
}))

// Horas 1-12. El 12 va arriba (ángulo 0).
const hourCells = computed(() => Array.from({ length: 12 }, (_, i) => {
    const hour = i === 0 ? 12 : i
    const p = polar(i * 30, R_HOUR_NUM)
    return { key: hour, hour, x: fmt(p.x), y: fmt(p.y), angle: i * 30 }
}))

// Minutos 0-55 de a 5. El 00 va arriba.
const minuteCells = computed(() => Array.from({ length: 12 }, (_, i) => {
    const p = polar(i * 30, R_MIN_NUM)
    return {
        key: i,
        minute: i * 5,
        label: String(i * 5).padStart(2, '0'),
        x: fmt(p.x), y: fmt(p.y),
        angle: i * 30,
    }
}))

// ── Estado ──────────────────────────────────────────────────────────────────
function parseHHMM(v) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || ''))
    if (!m) return null
    const hh = Number(m[1])
    const mm = Number(m[2])
    if (!Number.isFinite(hh) || hh < 0 || hh > 23) return null
    if (!Number.isFinite(mm) || mm < 0 || mm > 59) return null
    return { h24: hh, m: mm }
}

const initial = parseHHMM(props.value)
// Sin valor previo se arranca en la hora actual, que es lo más útil.
const now = new Date()
const startH = initial ? initial.h24 : now.getHours()
const startM = initial ? initial.m : 0

const mode = ref('hour')
const hour24 = ref(startH)
const minute = ref(startM)
const meridiem = ref(startH >= 12 ? 'PM' : 'AM')

// Hora en formato 12h (la que se ve en el dial y en el chip). Tiene que estar
// declarada antes del watch de abajo, que la lee de forma inmediata.
const hour12 = computed(() => {
    const h = hour24.value % 12
    return h === 0 ? 12 : h
})

// Ángulo destino dentro de 0-360.
const handAngleTarget = computed(() => {
    if (mode.value === 'minute') return minute.value * 6
    // En modo hora apunta EXACTA al número: antes sumaba medio grado por
    // minuto y al reabrir con 06:25 la manecilla quedaba 12.5° corrida del 6.
    return (hour12.value % 12) * 30
})

// Ángulo "desenvuelto" para renderizar. Se guarda fuera de 0-360 a propósito:
// la transición de CSS interpola el número tal cual, así que pasar de las 11
// (330°) al minuto 00 (0°) lo llevaba por -330° y la manecilla daba toda la
// vuelta. Acá se elige siempre el camino corto (+30° en ese caso).
const handAngle = ref(0)

watch(handAngleTarget, (target) => {
    const prev = handAngle.value
    let next = target
    while (next - prev > 180) next -= 360
    while (next - prev < -180) next += 360
    handAngle.value = next
}, { immediate: true })
const handRadius = computed(() => (mode.value === 'minute' ? R_HAND_MIN : R_HAND_HOUR))

// Qué anillo se ve activo: el externo en modo hora, el interno en modo minuto.
const isMinuteMode = computed(() => mode.value === 'minute')

// Con una hora ya establecida (la modal se abrió con valor) cada elección se
// aplica al input al instante y la modal NO se cierra: se sigue ajustando y
// se cierra desde afuera. Con una hora nueva, elegir el minuto (o AM/PM)
// completa el flujo y cierra.
function pickHour(hour) {
    hour24.value = (hour % 12) + (meridiem.value === 'PM' ? 12 : 0)
    mode.value = 'minute'
    if (initial) emit('select', currentHHMM())
}

function pickMinute(m) {
    minute.value = m
    if (initial) emit('select', currentHHMM())
    else emitValue()
}

function setMeridiem(mp) {
    const changed = meridiem.value !== mp
    if (changed) {
        meridiem.value = mp
        // El meridiano corre la hora 12h dentro del mismo día: 12 AM = 00, 12 PM = 12.
        const h12 = hour24.value % 12
        hour24.value = h12 === 0
            ? (mp === 'PM' ? 12 : 0)
            : h12 + (mp === 'PM' ? 12 : 0);
    }
    if (initial) {
        // Hora ya establecida: el cambio se aplica al input al instante y la
        // modal queda abierta para seguir ajustando (antes no se aplicaba
        // nunca y al reabrir seguía el PM/AM viejo).
        if (changed) emit('select', currentHHMM())
    } else {
        // Hora nueva desde cero: elegir AM/PM es el paso final, cierra con el
        // valor elegido (igual que al soltar/seleccionar el minuto).
        emitValue()
    }
}

function currentHHMM() {
    return `${String(hour24.value).padStart(2, '0')}:${String(minute.value).padStart(2, '0')}`
}

function emitValue() {
    emit('select', currentHHMM())
    emit('close')
}

// ── Arrastre ────────────────────────────────────────────────────────────────
// El dial se puede arrastrar (no solo tocar), igual que el original: el cursor
// pasa a grabbing, la manecilla sigue al puntero sin transición mientras se
// arrastra, y aparece el valor en la punta (floating-minute).
const svgRef = ref(null)
const dragging = ref(false)

function angleFromPointer(ev) {
    const svg = svgRef.value
    if (!svg) return 0
    const rect = svg.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    // dy invertido para que 0° sea arriba y crezca en sentido horario.
    const deg = (Math.atan2(ev.clientX - cx, cy - ev.clientY) * 180) / Math.PI
    return deg < 0 ? deg + 360 : deg
}

// Modo hora: 12 sectores de 30° → 1-12.
// Modo minuto: 60 sectores de 6° → cualquier minuto (0-59). Con 12 sectores
// solo se podían elegir 15/20/etc y era imposible parar en un 17.
function valueFromAngle(deg) {
    if (mode.value === 'minute') return Math.round(deg / 6) % 60
    const idx = Math.round(deg / 30) % 12
    return idx === 0 ? 12 : idx
}

function applyFromPointer(ev) {
    const v = valueFromAngle(angleFromPointer(ev))
    if (mode.value === 'minute') {
        minute.value = v
    } else {
        hour24.value = (v % 12) + (meridiem.value === 'PM' ? 12 : 0)
    }
}

function onPointerDown(ev) {
    const svg = svgRef.value
    if (!svg) return
    ev.preventDefault()
    dragging.value = true
    try { svg.setPointerCapture(ev.pointerId); } catch (e) { }
    applyFromPointer(ev)
}

function onPointerMove(ev) {
    if (!dragging.value) return
    ev.preventDefault()
    applyFromPointer(ev)
}

function onPointerUp(ev) {
    if (!dragging.value) return
    dragging.value = false
    try {
        svgRef.value && svgRef.value.releasePointerCapture(ev.pointerId);
    } catch (e) { }
    // Al soltar se aplica lo elegido. En hora ya establecida no se cierra
    // (mismo criterio que al tocar un número); en hora nueva, soltar en el
    // anillo de minutos cierra y soltar en horas pasa a minutos.
    if (initial) emit('select', currentHHMM())
    if (mode.value === 'minute') {
        if (!initial) emitValue()
    } else {
        mode.value = 'minute'
    }
}

// Lo que se dibuja dentro de la punta mientras se arrastra.
const floatingLabel = computed(() => {
    if (mode.value === 'minute') return String(minute.value).padStart(2, '0')
    // En hora va sin cero adelante: "6", no "06" (los minutos sí van con dos
    // dígitos, igual que los números del anillo interior).
    return String(hour12.value)
})

onMounted(() => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const root = document.querySelector('.hora')
    if (!root) return

    // Mismo lenguaje que el calendario: blur + opacidad + escala, y la onda
    // arranca en el CENTRO del reloj y se expande hacia todos lados (cara →
    // anillo interno de minutos → anillo externo de horas → ticks del borde).
    // La ventana tarda ~0.7s en abrirse (el recorte la revela del centro hacia
    // afuera), así que nada puede animar antes de ~0.3s o queda tapado.
    const chips = root.querySelectorAll('.time-chip')
    const colon = root.querySelector('.colon')
    const periodChips = root.querySelectorAll('.period-chip')
    const face = root.querySelector('.dial .face')
    const minuteNums = root.querySelectorAll('.dial .num-minute')
    const hourNums = root.querySelectorAll('.dial .num-hour')
    const ticks = root.querySelectorAll('.dial .tick')
    const hand = root.querySelector('.dial .hand-group')
    const dot = root.querySelector('.dial .center-dot')
    const nums = root.querySelectorAll('.dial .num')

    const tl = gsap.timeline({
        defaults: { ease: 'power2.out' },
        // Red de seguridad: si por lo que sea un tween quedara a medias, los
        // números vuelven a su estado natural al terminar.
        onComplete: () => gsap.set(nums, { clearProps: 'opacity,filter,transform' }),
    })

    // Titular y AM/PM: entran con la ventana, igual que el título y las
    // flechas del calendario.
    if (chips.length) tl.from(chips, {
        opacity: 0, filter: 'blur(8px)', scale: 0.88,
        transformOrigin: 'center center', duration: 0.34,
        stagger: { each: 0.05 },
    }, 0.3)
    if (colon) tl.from(colon, { opacity: 0, duration: 0.2 }, 0.32)
    if (periodChips.length) tl.from(periodChips, {
        opacity: 0, filter: 'blur(8px)', scale: 0.8,
        transformOrigin: 'center center', duration: 0.3,
        stagger: { each: 0.05 },
    }, 0.34)

    // El epicentro: la cara del reloj brota desde el centro (120,120) y desde
    // ahí la onda se expande en todas las direcciones. Cada anillo entra
    // COMPLETO a la vez (no como barrido): el círculo entero crece hacia todos
    // los lados. Primero el interno (minutos, r=60), después el externo
    // (horas, r=96) y por último los ticks del borde (r=104-110).
    if (face) tl.from(face, {
        opacity: 0, scale: 0.15, transformOrigin: 'center center', duration: 0.5,
    }, 0.36)
    if (dot) tl.from(dot, { opacity: 0, duration: 0.24 }, 0.44)
    if (minuteNums.length) tl.from(minuteNums, {
        opacity: 0, filter: 'blur(6px)', scale: 0.45,
        transformOrigin: 'center center', duration: 0.42,
    }, 0.5)
    if (hourNums.length) tl.from(hourNums, {
        opacity: 0, filter: 'blur(6px)', scale: 0.45,
        transformOrigin: 'center center', duration: 0.42,
    }, 0.62)
    if (ticks.length) tl.from(ticks, {
        opacity: 0, duration: 0.3,
    }, 0.68)
    // La manecilla entra AL FINAL: recién cuando los dos anillos de números ya
    // están puestos (el de horas termina en 0.62 + 0.42 = 1.04).
    if (hand) tl.from(hand, { opacity: 0, duration: 0.1 }, 0.77)
})
</script>

<template>
    <div class="time-picker">
        <!-- Titular: chip de hora activo + ':' + chip de minuto -->
        <div class="header">
            <button type="button" class="time-chip" :class="{ active: !isMinuteMode }" @click="mode = 'hour'">
                {{ String(hour12).padStart(2, '0') }}
            </button>
            <span class="colon">:</span>
            <button type="button" class="time-chip" :class="{ active: isMinuteMode }" @click="mode = 'minute'">
                {{ String(minute).padStart(2, '0') }}
            </button>
        </div>

        <!-- Dial -->
        <div class="dial-wrapper">
            <svg ref="svgRef" class="dial" :class="{ dragging }" viewBox="0 0 240 240" data-no-drag=""
                role="group" aria-label="Selector de hora" @pointerdown="onPointerDown"
                @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp">
                <circle class="face" :cx="CX" :cy="CY" r="112" />

                <g class="ticks">
                    <line v-for="t in ticks" :key="t.key" class="tick" :class="{ hour: t.isHour }"
                        :x1="t.x1" :y1="t.y1" :x2="t.x2" :y2="t.y2" />
                </g>

                <!-- Anillo de horas -->
                <g class="ring outer-ring" :class="{ active: !isMinuteMode }">
                    <g v-for="c in hourCells" :key="'h' + c.key" class="num-cell">
                        <circle class="num-hit" :cx="c.x" :cy="c.y" r="16" @click="pickHour(c.hour)" />
                        <text class="num num-hour" :class="{ selected: !isMinuteMode && c.hour === hour12 }"
                            :x="c.x" :y="c.y">{{ c.hour }}</text>
                    </g>
                </g>

                <!-- Anillo de minutos -->
                <g class="ring inner-ring" :class="{ active: isMinuteMode }">
                    <g v-for="c in minuteCells" :key="'m' + c.key" class="num-cell">
                        <circle class="num-hit" :cx="c.x" :cy="c.y" r="14" @click="pickMinute(c.minute)" />
                        <text class="num num-minute" :class="{ selected: isMinuteMode && c.minute === minute }"
                            :x="c.x" :y="c.y">{{ c.label }}</text>
                    </g>
                </g>

                <!-- Manecilla + punto central -->
                <g class="hand-group" :class="{ dragging }" :style="{ transform: `rotate(${handAngle}deg)` }">
                    <line class="hand-line" :x1="CX" :y1="CY" :x2="CX" :y2="CY - handRadius" />
                    <circle class="hand-tip" :cx="CX" :cy="CY - handRadius" :r="R_HAND_TIP" />
                    <!-- Contrarrota para quedar siempre derecho: la etiqueta va
                         dentro del grupo que rota, así que sin esto el número
                         queda boca abajo cuando la manecilla apunta abajo. -->
                    <text class="floating-minute" :x="CX" :y="CY - handRadius"
                        :style="{ transformOrigin: `${CX}px ${CY - handRadius}px`, transform: `rotate(${-handAngle}deg)` }">{{ floatingLabel }}</text>
                </g>
                <circle class="center-dot" :cx="CX" :cy="CY" r="3.5" />
            </svg>
        </div>

        <!-- AM / PM -->
        <div class="period-row">
            <button type="button" class="period-chip" :class="{ active: meridiem === 'AM' }"
                @click="setMeridiem('AM')">AM</button>
            <button type="button" class="period-chip" :class="{ active: meridiem === 'PM' }"
                @click="setMeridiem('PM')">PM</button>
        </div>
    </div>
</template>