<script setup>
// Selector de fecha para inputFecha, con el look del diseño (400x370.15,
// radio 32). Sin <style>: usa panel.css tal cual, como AccountModal y
// DeleteConfirmModal; el tamaño lo da la clase 'calendario' que ModalHost
// aplica sobre .modal-window.
//
// El input sigue siendo la fuente de verdad del valor ISO (YYYY-MM-DD): este
// componente solo devuelve la fecha elegida y no toca el input.
import { ref, computed, onMounted } from 'vue'
import gsap from 'gsap'

const props = defineProps({
  // 'YYYY-MM-DD' o '' si no hay fecha elegida.
  value: { type: String, default: '' },
  // Cota inferior opcional en ISO (no se puede elegir antes).
  min: { type: String, default: '' },
})

const emit = defineEmits(['close', 'select'])

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]
//Lunes primero, como el diseño.
const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do']

// La rejilla siempre es de 6 filas x 7 columnas: se completa con los días del
// mes vecino para que la altura no cambie al navegar de mes. CAL_COLS lo usa
// el stagger radial del reveal para expandirse en rondas y no en columnas.
const CAL_ROWS = 6
const CAL_COLS = 7

const pad = (n) => String(n).padStart(2, '0')

function parseIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (!y || !mo || !d) return null
  return { y, mo, d }
}

function toIso(y, mo, d) {
  return `${y}-${pad(mo + 1)}-${pad(d)}`
}

const initial = parseIso(props.value)
const today = new Date()

const viewYear = ref(initial ? initial.y : today.getFullYear())
const viewMonth = ref(initial ? initial.mo - 1 : today.getMonth())
const selected = ref(props.value || '')

const title = computed(() => `${MESES[viewMonth.value]} de ${viewYear.value}`)
const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate())

// Rejilla de 6 filas x 7 columnas arrancando en lunes. Se completa con los días
// del mes vecino para que la altura sea siempre la misma.
const cells = computed(() => {
    const y = viewYear.value
    const m = viewMonth.value
    const first = new Date(y, m, 1)
    // getDay(): 0 domingo. Se rota para que lunes sea la columna 0.
    const lead = (first.getDay() + 6) % 7
    const out = []
    for (let i = 0; i < CAL_ROWS * CAL_COLS; i++) {
        const day = new Date(y, m, 1 - lead + i)
        out.push({
            iso: toIso(day.getFullYear(), day.getMonth(), day.getDate()),
            day: day.getDate(),
            outside: day.getMonth() !== m,
        })
    }
    return out
})

const minIso = computed(() => props.min || '')

function isDisabled(iso) {
  return !!minIso.value && iso < minIso.value
}

function prevMonth() {
  if (viewMonth.value === 0) {
    viewMonth.value = 11
    viewYear.value -= 1
  } else {
    viewMonth.value -= 1
  }
}

function nextMonth() {
  if (viewMonth.value === 11) {
    viewMonth.value = 0
    viewYear.value += 1
  } else {
    viewMonth.value += 1
  }
}

function pick(iso) {
    if (isDisabled(iso)) return
    // Se emite primero la fecha y después el cierre: el host escucha 'close'
    // para correr la animación de salida de la ventana.
    emit('select', iso)
    emit('close')
}

// Navegación por teclado dentro de la grilla.
function onKeydown(e) {
  const map = {
    ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
  }
  if (e.key === 'PageUp') { e.preventDefault(); prevMonth(); return }
  if (e.key === 'PageDown') { e.preventDefault(); nextMonth(); return }
  if (!(e.key in map)) return
  e.preventDefault()
  const cur = parseIso(selected.value) || parseIso(todayIso)
  if (!cur) return
  const d = new Date(cur.y, cur.mo - 1, cur.d + map[e.key])
  if (d.getMonth() !== viewMonth.value || d.getFullYear() !== viewYear.value) {
    viewYear.value = d.getFullYear()
    viewMonth.value = d.getMonth()
  }
  selected.value = toIso(d.getFullYear(), d.getMonth(), d.getDate())
}

onMounted(() => {
    // La ventana ya la anima el motor (Flip desde el input) y tarda ~0.7s en
    // abrirse: el contenedor recorta el contenido mientras crece, así que lo
    // que anima antes de ~0.3s queda tapado y parece no tener efecto (les
    // pasaba al título y a las flechas). Por eso ahora TODOS los elementos
    // arrancan recién cuando la ventana dejó de crecer.
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return

    const root = document.querySelector('.calendario')
    if (!root) return

    const title = root.querySelectorAll('.cal-title')
    const navBtns = root.querySelectorAll('.cal-nav-btn')
    const week = root.querySelectorAll('.cal-weekday')
    const days = root.querySelectorAll('.cal-day')

    const tl = gsap.timeline({ defaults: { ease: 'power2.out' } })

    // Título y flechas de navegación.
    if (title.length) {
        tl.from(title, {
            opacity: 0, filter: 'blur(8px)', scale: 0.9,
            transformOrigin: 'center center', duration: 0.42,
        }, 0.3)
    }
    if (navBtns.length) {
        tl.from(navBtns, {
            opacity: 0, filter: 'blur(8px)', scale: 0.7,
            transformOrigin: 'center center', duration: 0.34,
            stagger: { each: 0.06 },
        }, 0.34)
    }
    if (week.length) {
        tl.from(week, {
            opacity: 0, filter: 'blur(6px)', scale: 0.5,
            transformOrigin: 'center center', duration: 0.34,
            // La fila de la semana se abre desde el día del medio hacia los
            // costados, no de izquierda a derecha.
            stagger: { each: 0.03, from: 'center' },
        }, 0.36)
    }
    if (days.length) {
        // CAL_ROWS x CAL_COLS: el stagger con `grid` reparte el retardo por
        // distancia a la celda central en AMBOS ejes a la vez, así el revelado
        // es redondo (como una onda que sale del centro). Sin `grid`, GSAP
        // reparte por el orden del DOM y el efecto queda vertical.
        const rows = Math.ceil(days.length / CAL_COLS) || 1
        tl.from(days, {
            opacity: 0,
            filter: 'blur(6px)',
            scale: 0.82,
            transformOrigin: 'center center',
            duration: 0.4,
            stagger: { grid: [rows, CAL_COLS], from: 'center', amount: 0.24 },
        }, 0.4)
    }
})
</script>

<template>
  <div class="cal-content" @keydown="onKeydown">
    <div class="cal-head">
      <h2 class="cal-title">{{ title }}</h2>
      <div class="cal-nav">
        <button type="button" class="cal-nav-btn" aria-label="Mes anterior" @click="prevMonth">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <button type="button" class="cal-nav-btn" aria-label="Mes siguiente" @click="nextMonth">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
    </div>

    <div class="cal-week">
      <span v-for="d in DIAS_SEMANA" :key="d" class="cal-weekday">{{ d }}</span>
    </div>

    <div class="cal-grid">
      <button v-for="c in cells" :key="c.iso" type="button" class="cal-day"
        :class="{
          'is-outside': c.outside,
          'is-today': c.iso === todayIso,
          'is-selected': c.iso === selected,
          'is-disabled': isDisabled(c.iso),
        }" :aria-label="c.iso" :aria-pressed="c.iso === selected" @click="pick(c.iso)">
        {{ c.day }}
      </button>
    </div>
  </div>
</template>