import { createRouter, createWebHistory } from 'vue-router'
import Home from './components/Home.vue'
import Noticias from './components/Noticias/Noticias.vue'
import Eventos from './components/Eventos/Eventos.vue'
import Panel from './components/Panel/Panel.vue'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  {
    path: '/noticias',
    name: 'Noticias',
    component: Noticias
  },
  {
    path: '/eventos',
    name: 'Eventos',
    component: Eventos
  },
  {
    path: "/panel",
    name: "Panel",
    component: Panel
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0, left: 0 }
  }
})

// Las notificaciones SILEO son exclusivas de /panel. Como /panel es una ruta
// del SPA, navegar no recarga la página: los toasts que ya estaban en pantalla
// (y el contenedor que SILEO agrega al body) sobreviven al cambio de ruta.
// Al salir del panel se vacían los toasts pendientes.
router.afterEach((to) => {
  if (to.path === '/panel') return
  try {
    if (window.sileo && typeof window.sileo.clear === 'function') {
      window.sileo.clear()
    }
  } catch (e) {
    // noop
  }
})

export default router
