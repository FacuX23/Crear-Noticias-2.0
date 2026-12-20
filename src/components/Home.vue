<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import './home.css'
import { initWeather } from './wather.js'
import { useModalStore } from './modal.js'
import LoginModal from './LoginModal.vue'

const router = useRouter()
const modalStore = useModalStore()

// El CTA cambia de texto según la sesión, igual que el nav-button.
// En móvil (≤768px, el mismo breakpoint del resto de la app) va abreviado
// a "Panel", como la barra inferior.
const isLoggedIn = ref(false)
const isMobile = ref(false)
const panelLabel = computed(() => {
  if (!isLoggedIn.value) return 'Iniciar sesión'
  return isMobile.value ? 'Panel' : 'Ir a panel de estudiante'
})

let mobileQuery = null
const syncMobile = (e) => { isMobile.value = e.matches }

function getBtnProps(el) {
  if (!el) return [null, null]
  return [el, {
    borderRadius: getComputedStyle(el).borderRadius,
    background: getComputedStyle(el).background,
    boxShadow: getComputedStyle(el).boxShadow,
  }]
}

function openLogin(event) {
  // Si ya hay sesión, ir directo al panel
  if (sessionStorage.getItem('session_token')) {
    router.push('/panel')
    return
  }

  // Flip estándar tipo morph desde el botón (igual que Modal Simple/Configuración
  // de la demo): sin liquidAnimation, sin hideOrigin, sin absolute/position.
  // noAutoFocus: no focar el email al abrir (en mobile evita que el teclado
  // abra a mitad del morph y lagee); el teclado abre al tocar el campo.
  const [el, props] = getBtnProps(event?.currentTarget ?? null)
  modalStore.open(LoginModal, { noAutoFocus: true }, 'login-modal-window', el, props)
}

onMounted(() => {
  initWeather()
  isLoggedIn.value = !!sessionStorage.getItem('session_token')

  mobileQuery = window.matchMedia('(max-width: 768px)')
  isMobile.value = mobileQuery.matches
  if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', syncMobile)
  else if (mobileQuery.addListener) mobileQuery.addListener(syncMobile)

  // Soporte para redirección ?login=required cuando se entra directo a /panel sin token
  if (window.location.search.includes('login=required')) {
    window.history.replaceState({}, document.title, window.location.pathname)
    openLogin()
  }
})

onUnmounted(() => {
  if (!mobileQuery) return
  if (mobileQuery.removeEventListener) mobileQuery.removeEventListener('change', syncMobile)
  else if (mobileQuery.removeListener) mobileQuery.removeListener(syncMobile)
  mobileQuery = null
})
</script>

<template>
<div class="page-home">
    <div class="mobile-top-nav" aria-label="Navegación">
        <router-link to="/noticias" class="mobile-top-item" style="text-decoration: none;">
            <svg class="mobile-nav-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
                <path d="M18 14h-8"></path>
                <path d="M15 18h-5"></path>
                <path d="M10 6h8v4h-8V6Z"></path>
            </svg>
            <span>Noticias</span>
        </router-link>
        <router-link to="/eventos" class="mobile-top-item" style="text-decoration: none;">
            <svg class="mobile-nav-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
                <path d="M8 14h.01"></path>
                <path d="M12 14h.01"></path>
                <path d="M16 14h.01"></path>
                <path d="M8 18h.01"></path>
                <path d="M12 18h.01"></path>
                <path d="M16 18h.01"></path>
            </svg>
            <span>Eventos</span>
        </router-link>
        <a href="/panel" class="mobile-top-item" style="text-decoration: none;" data-login-setup="true" @click.prevent="openLogin">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user-icon lucide-user"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            <span></span>
        </a>
    </div>

    <header class="header">
        <div class="header-container">
            <div class="header-content">
                <!-- Logo -->
                <router-link to="/" class="logo-link">
                    <div class="logo-icon">
                        <img src="/src/assets/logo.png" alt="Logo" class="logo-icon">
                    </div>
                    <span class="logo-text">Escuela Crear</span>
                </router-link>
                
                <!-- Navigation -->
                <nav class="nav">
                    <router-link to="/noticias" class="nav-link">
                        <svg class="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
                            <path d="M18 14h-8"></path>
                            <path d="M15 18h-5"></path>
                            <path d="M10 6h8v4h-8V6Z"></path>
                        </svg>
                        <span class="nav-text">Noticias</span>
                    </router-link>
                    <router-link to="/eventos" class="nav-link">
                        <svg class="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                            <path d="M8 14h.01"></path>
                            <path d="M12 14h.01"></path>
                            <path d="M16 14h.01"></path>
                            <path d="M8 18h.01"></path>
                            <path d="M12 18h.01"></path>
                            <path d="M16 18h.01"></path>
                        </svg>
                        <span class="nav-text">Eventos</span>
                    </router-link>
                    <a href="/panel" class="nav-button" data-login-setup="true" @click.prevent="openLogin">
                       <span class="nav-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user-icon lucide-user"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                       </span>
                    Iniciar sesión
                    </a>
                </nav>
            </div>         
        </div>
    </header>

    <div class="min-h-screen">
        <!-- Hero -->
        <section class="hero">
            <div class="container">
                <div class="hero-grid">
                    <!-- Left: Text -->
                    <div class="hero-text">
                        <h1 class="hero-title">
                            Escuela Secundaria<br />
                            <span class="hero-title-accent">Crear</span>
                        </h1>
                        <p class="hero-description">
                            Mantente informado sobre las últimas noticias y eventos de nuestra comunidad educativa.
                        </p>
                        <div class="hero-buttons">
                             <!-- <router-link to="/noticias">
                                    <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
                                    <path d="M18 14h-8"></path>
                                    <path d="M15 18h-5"></path>
                                    <path d="M10 6h8v4h-8V6Z"></path>
                                </svg>
                                Ver Noticias
                            </router-link> -->
                            <router-link to="/noticias" class="btn btn-secondary2">
                                <svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
                                    <path d="M18 14h-8"></path>
                                    <path d="M15 18h-5"></path>
                                    <path d="M10 6h8v4h-8V6Z"></path>
                                </svg>
                                Explorar novedades
                            </router-link>
                        </div>
                    </div>

                    <!-- Right: Image -->
                    <div class="hero-image-wrapper">
                        <div class="hero-image-container">
                            <img 
                                src="/src/assets/escuela.png" 
                                alt="Estudiantes de la Escuela Crear"
                                class="hero-image"
                            />
                        </div>
                        <div class="hero-decoration-large"></div>
                        <div class="hero-decoration-small"></div>
                    </div>
                </div>
            </div>
        </section>

        <!-- Weather Card Section -->
    <section class="container weather-section">
        <div class="weather-card">
            <div class="weather-header">
                <div class="weather-title">
                    <h3>Clima en Concordia</h3>
                    <p class="weather-location">Entre Ríos, Argentina</p>
                </div>
                <div class="weather-icon" id="weatherIcon">
                    <!-- El icono se actualizará dinámicamente aquí -->
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>
                    </svg>
                </div>
            </div>

            

            <!-- Weather Data -->
            <div class="weather-grid hidden" id="weatherData">
                <div>
                    <div class="weather-temp" id="temperature">--°C</div>
                    <p class="weather-description" id="description">--</p>
                </div>
                <div class="weather-stat">
                    <div class="weather-stat-icon icon-droplet"></div>
                    <div>
                        <div class="weather-stat-value" id="humidity">--%</div>
                        <p class="weather-stat-label">Humedad</p>
                    </div>
                </div>
                <div class="weather-stat">
                    <div class="weather-stat-icon icon-wind"></div>
                    <div>
                        <div class="weather-stat-value" id="windSpeed">-- km/h</div>
                        <p class="weather-stat-label">Viento</p>
                    </div>
                </div>
            </div>

            <!-- Error State -->
            <p class="hidden" id="errorState">No se pudo cargar el clima</p>
        </div>

        <!-- Botón para ver siguientes días -->
<button class="weather-forecast-toggle" id="forecastToggle">
    Ver los siguientes días
    <svg class="forecast-arrow" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
</button>

<!-- Pronóstico extendido (oculto por defecto) -->
<div class="forecast-extended" id="forecastExtended">
    <div class="forecast-days-grid" id="forecastDaysGrid">
        <!-- Las cards se generarán dinámicamente aquí -->
    </div>
</div>
    </section>

        <!-- CTA Panel Section -->
    <section class="container cta-section">
        <div class="cta-wrapper">
            <div class="cta-card">
                <div class="cta-icon">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user-plus-icon lucide-user-plus"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/></svg>
                </div>
                <h2 class="cta-title">Accede como estudiante o profesor al panel</h2>
                <button type="button" id="loginButton" class="cta-link" style="border-color: transparent; cursor: pointer;" @click="openLogin">
                    {{ panelLabel }} 
                    <span class="arrow-icon icon-arrow"></span>
                </button>
            </div>
        </div>
    </section>



    <!-- HTML del botón (antes de </body>) -->
    <button id="scrollToTop" class="scroll-to-top" aria-label="Volver arriba">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="18 15 12 9 6 15"></polyline>
        </svg>
    </button>
    </div>
</div>
</template>
