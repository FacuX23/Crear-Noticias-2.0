<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import './eventos.css'
import { useModalStore } from '../modal.js'
import LoginModal from '../LoginModal.vue'
import { initEventosPage } from './eventos-page.js'

const router = useRouter()
const modalStore = useModalStore()

function getBtnProps(el) {
  if (!el) return [null, null]
  return [el, {
    borderRadius: getComputedStyle(el).borderRadius,
    background: getComputedStyle(el).background,
    boxShadow: getComputedStyle(el).boxShadow,
  }]
}

function openLogin(event) {
  if (sessionStorage.getItem('session_token')) {
    router.push('/panel')
    return
  }

  // Misma apertura que Home: Flip estándar tipo morph desde el botón.
  const [el, props] = getBtnProps(event?.currentTarget ?? null)
  modalStore.open(LoginModal, { noAutoFocus: true }, 'login-modal-window', el, props)
}

onMounted(() => {
  initEventosPage()
})
</script>

<template>
<div class="page-eventos">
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
        <router-link to="/" class="mobile-top-item" style="text-decoration: none;">
            <svg class="mobile-nav-icon" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"></path><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>
            <span>Inicio</span>
        </router-link>
    </div>

    <!-- Header -->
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

                <!-- Mobile Menu Button -->
                <button class="mobile-menu-button" id="mobileMenuButton" aria-label="Toggle menu">
                    <svg class="menu-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="3" y1="12" x2="21" y2="12"></line>
                        <line x1="3" y1="6" x2="21" y2="6"></line>
                        <line x1="3" y1="18" x2="21" y2="18"></line>
                    </svg>
                </button>
            </div>

            <!-- Mobile Menu -->
            <nav class="mobile-nav" id="mobileNav">
                <router-link to="/noticias" class="mobile-nav-link">
                    <svg class="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
                        <path d="M18 14h-8"></path>
                        <path d="M15 18h-5"></path>
                        <path d="M10 6h8v4h-8V6Z"></path>
                    </svg>
                    <span class="nav-text">Noticias</span>
                </router-link>
                <router-link to="/eventos" class="mobile-nav-link">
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
                <a href="/panel" class="nav-button">
                    <span class="nav-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user-round-icon lucide-user-round"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>
                    </span>
                    Ir a panel de estudiante
                </a>
            </nav>
        </div>
    </header>

    <!-- Main Content -->
    <div class="min-h-screen">
        <div class="container">
            <!-- Page Header -->
            <div class="page-header">
                <div class="page-title-wrapper">
                    <div class="page-icon">
                        <svg class="icon-large" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
                    </div>
                    <h1 class="page-title">Eventos</h1>
                </div>
                <p class="page-description">
                    Descubre las próximas actividades de la Escuela Crear
                </p>
            </div>

            <!-- Loading State -->
            <div id="loadingState" class="loading-state">
                <div class="eventos-grid">
                    <div class="skeleton-public-card">
                        <div class="skeleton skeleton-media"></div>
                        <div class="skeleton-content">
                            <div class="skeleton skeleton-title"></div>
                            <div class="skeleton skeleton-info-box"></div>
                            <div class="skeleton skeleton-text-line"></div>
                            <div class="skeleton skeleton-text-line short"></div>
                        </div>
                    </div>
                    <div class="skeleton-public-card">
                        <div class="skeleton skeleton-media"></div>
                        <div class="skeleton-content">
                            <div class="skeleton skeleton-title"></div>
                            <div class="skeleton skeleton-info-box"></div>
                            <div class="skeleton skeleton-text-line"></div>
                            <div class="skeleton skeleton-text-line short"></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Empty State -->
            <div id="emptyState" class="empty-state" style="display: none;">
                <div class="empty-icon">
                    <svg class="icon-xl" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
                </div>
                <h2 class="empty-title">No hay eventos</h2>
                <p class="empty-description">Aún no se han programado eventos</p>
            </div>

            <!-- Events Grid -->
            <div id="eventosGrid" class="eventos-grid" style="display: none;">
                <!-- Los eventos se cargarán dinámicamente aquí -->
            </div>
        </div>
    </div>

    <!-- Modal Overlay -->
    <div id="modalOverlay" class="modal-overlay"></div>

    <!-- Contenedor para tarjetas expandidas -->
    <div id="expandedContainer"></div>



    <!-- HTML del botón (antes de </body>) -->
    <button id="scrollToTop" class="scroll-to-top" aria-label="Volver arriba">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="18 15 12 9 6 15"></polyline>
        </svg>
    </button>

</div>
</template>