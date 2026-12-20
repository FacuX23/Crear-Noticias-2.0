<script setup>
import { onMounted } from 'vue'
import './panel.css'
import './ripple-efect.js'
import { initPanel } from './panel.js'
import { initNavIndicator } from './nav-indicator.js'

onMounted(() => {
  initPanel()
  initNavIndicator() 
})
</script>

<template>
        <div class="mobile-top-nav" aria-label="Navegación">
        <button class="mobile-top-item active" data-tab="noticias" type="button">
            <svg class="mobile-nav-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path
                    d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2">
                </path>
                <path d="M18 14h-8"></path>
                <path d="M15 18h-5"></path>
                <path d="M10 6h8v4h-8V6Z"></path>
            </svg>
            <span>Noticias</span>
        </button>
        <button class="mobile-top-item" data-tab="eventos" type="button">
            <svg class="mobile-nav-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
        </button>
        <!-- <button class="mobile-top-item" data-tab="eventos-inscriptos" type="button">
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
            <span>Eventos inscriptos</span>
        </button> -->
        <router-link to="/" class="mobile-top-item" style="text-decoration: none;">
            <svg class="mobile-nav-icon" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"></path>
                <path
                    d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z">
                </path>
            </svg>
            <span>Inicio</span>
        </router-link>
    </div>

    <div class="mobile-bottom-nav" aria-label="Opciones">
        <button class="mobile-bottom-item" data-tab="usuarios" type="button">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                class="lucide lucide-users-icon lucide-users">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <path d="M16 3.128a4 4 0 0 1 0 7.744" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <circle cx="9" cy="7" r="4" />
            </svg>
            <span>Usuarios</span>
        </button>
        <button class="mobile-bottom-item" type="button" id="accountBtnMobile" onclick="openCuentaModal(this)">
            <svg class="mobile-nav-icon" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
            </svg>
            <span>Cuenta</span>
        </button>
        <button class="mobile-bottom-item mobile-bottom-logout" type="button" id="logoutBtnMobile">
            <svg class="mobile-nav-icon" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" x2="9" y1="12" y2="12"></line>
            </svg>
            <span>Salir</span>
        </button>
    </div>

    <!-- Main Panel -->
    <div id="panelContent" class="panel-wrapper">
        <!-- Sidebar -->
        <aside class="sidebar">
            <div class="sidebar-header">
                <div class="sidebar-logo">
                    <div class="logo-icon">
                        <img src="/src/assets/logo.png" alt="Logo" class="logo-icon">
                    </div>
                    <span class="sidebar-logo-text">Panel Crear</span>
                </div>
            </div>

            <!-- <router-link to="/" class="logo-link">
                    <div class="logo-icon">
                        <img src="../imagenes/logo.png" alt="Logo" class="logo-icon">
                    </div>
                    <span class="logo-text">Escuela Crear</span>
                </router-link> -->

            <nav class="sidebar-nav">
                <h2 class="sidebar-title2">Menú</h2>
                <button class="sidebar-nav-item active ripple_effect" data-tab="noticias">
                    <svg class="sidebar-icon" width="20" height="20" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path
                            d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2">
                        </path>
                        <path d="M18 14h-8"></path>
                        <path d="M15 18h-5"></path>
                        <path d="M10 6h8v4h-8V6Z"></path>
                    </svg>
                    <span>Noticias</span>
                </button>
                <button class="sidebar-nav-item ripple_effect" data-tab="eventos">
                    <svg class="sidebar-icon" width="20" height="20" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
                </button>
                <!-- <button class="sidebar-nav-item ripple_effect" data-tab="eventos-inscriptos">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-calendar-check-icon lucide-calendar-check"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>
                    <span>Eventos inscriptos</span>
                </button> -->
                <router-link to="/" style="text-decoration: none;"
                    class="sidebar-nav-item ripple_effect" data-tab="home">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                        class="lucide lucide-house w-5 h-5">
                        <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"></path>
                        <path
                            d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z">
                        </path>
                    </svg>
                    <span>Volver al inicio</span>
                </router-link>

                <h2 class="sidebar-title">Opciones</h2>

                <button class="sidebar-nav-item ripple_effect" data-tab="usuarios">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                        class="lucide lucide-users-icon lucide-users">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                        <path d="M16 3.128a4 4 0 0 1 0 7.744" />
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                        <circle cx="9" cy="7" r="4" />
                    </svg>
                    <span>Gestión de Usuarios</span>
                </button>

                <button class="sidebar-nav-item ripple_effect" data-tab="account" id="accountBtn"
                    onclick="openCuentaModal(this)">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                        class="lucide lucide-user w-5 h-5">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                    <span>Cuenta</span>
                </button>

                <button class="sidebar-nav-item ripple_effect" id="logoutBtn">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                        class="lucide lucide-log-out w-5 h-5">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                        <polyline points="16 17 21 12 16 7"></polyline>
                        <line x1="21" x2="9" y1="12" y2="12"></line>
                    </svg>
                    <span>Cerrar sesión</span>
                </button>

                <!-- <div class="sidebar-nav-divider"></div>
                
                <button class="sidebar-account-btn" id="accountBtn">
                    <div class="account-avatar">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                            <circle cx="12" cy="7" r="4"></circle>
                        </svg>
                    </div>
                    <div class="account-info">
                        <div class="account-name" id="userName">Usuario</div>
                        <div class="account-email" id="userEmail">email@ejemplo.com</div>
                    </div>
                </button>
                <button class="sidebar-logout-btn" id="logoutBtn">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                        <polyline points="16 17 21 12 16 7"></polyline>
                        <line x1="21" y1="12" x2="9" y2="12"></line>
                    </svg>
                    Cerrar Sesión
                </button> -->
            </nav>
            <div class="sidebar-footer">
            </div>
        </aside>
        
        <main class="main-content">
            <div class="content-wrapper">
                <div class="content-header">
                    <h1 class="content-title" id="contentTitle">Gestión de Noticias</h1>
                    <p class="content-subtitle" id="contentSubtitle">Bienvenido</p>
                </div>

                <button id="addBtn" class="add-button">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                        stroke-linecap="round" stroke-linejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    <span id="addBtnText">Agregar Noticia</span>
                </button>

                <div id="usersSection" style="display: none;">
                    <div class="form-card" style="margin-bottom: 16px;">
                        <h2 class="form-title">Crear Usuario</h2>

                        <form id="usersCreateForm" class="form-content">
                            <div class="form-group">
                                <label class="form-label">Nombre de usuario</label>
                                <input type="text" id="userNuevoUsuario" class="form-input" autocomplete="username"
                                    placeholder="Julián Melgar">
                            </div>

                            <div class="form-group">
                                <label class="form-label">Correo electrónico</label>
                                <input type="email" id="userNuevoEmail" class="form-input" autocomplete="email"
                                    placeholder="alumno@escuelacrear.com.ar">
                            </div>

                            <div class="form-group">
                                <label class="form-label">Contraseña</label>
                                <div class="password-field">
                                    <input type="password" id="userNuevoPassword" class="form-input"
                                        autocomplete="new-password" placeholder="••••••••">
                                    <button type="button" class="password-toggle"
                                        aria-label="Mostrar u ocultar contraseña"
                                        onclick="togglePasswordVisibility('userNuevoPassword', this)">
                                        <svg class="password-icon password-icon-show" xmlns="http://www.w3.org/2000/svg"
                                            width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                                            <circle cx="12" cy="12" r="3" />
                                        </svg>
                                        <svg class="password-icon password-icon-hide" xmlns="http://www.w3.org/2000/svg"
                                            width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path
                                                d="M10.733 5.076A10.744 10.744 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                                            <path
                                                d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                                            <line x1="2" y1="2" x2="22" y2="22" />
                                            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                                        </svg>
                                    </button>
                                </div>
                            </div>

                            <div class="form-group" style="position: relative;">
                                <label class="form-label">Rol</label>
                                <!-- Select oculto para compatibilidad con JS existente -->
                                <select id="userNuevoRol" style="display: none;">
                                    <option value="alumno">Alumno</option>
                                    <option value="profesor">Profesor</option>
                                    <option value="director">Director</option>
                                </select>
                                <!-- Componente select personalizado -->
                                <div class="custom-select-wrapper" id="customRolWrapper">
                                    <div class="custom-select-trigger" id="customRolTrigger">
                                        <span id="customRolText">Alumno</span>
                                        <svg class="custom-select-arrow" xmlns="http://www.w3.org/2000/svg" width="18"
                                            height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <polyline points="6 9 12 15 18 9"></polyline>
                                        </svg>
                                    </div>
                                    <div class="custom-select-options" id="customRolOptions">
                                        <div class="custom-select-option selected" data-value="alumno">Alumno</div>
                                        <div class="custom-select-option" data-value="profesor">Profesor</div>
                                        <div class="custom-select-option" data-value="director">Director</div>
                                    </div>
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">Ciclo lectivo</label>
                                <div class="dias-stepper" data-min="2000" data-max="2100" data-fallback="2026">
                                    <button type="button" class="dias-stepper-btn" data-dias-step="-1"
                                        aria-label="Restar un año">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                            stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                                            aria-hidden="true">
                                            <line x1="5" x2="19" y1="12" y2="12"></line>
                                        </svg>
                                    </button>
                                    <input type="number" id="userNuevoCiclo" class="dias-stepper-value" min="2000" max="2100"
                                        value="2026" placeholder="2026" inputmode="numeric" aria-label="Ciclo lectivo">
                                    <button type="button" class="dias-stepper-btn" data-dias-step="1"
                                        aria-label="Sumar un año">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                            stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                                            aria-hidden="true">
                                            <line x1="12" x2="12" y1="5" y2="19"></line>
                                            <line x1="5" x2="19" y1="12" y2="12"></line>
                                        </svg>
                                    </button>
                                </div>
                            </div>

                            <div id="usersMessage" class="form-hint" style="display: none;"></div>

                            <div class="form-buttons">
                                <button id="userCancelBtn" class="btn-secondary" type="button">Limpiar</button>
                                <button id="userCreateBtn" class="btn-primary" type="button">Crear usuario</button>
                            </div>
                        </form>
                    </div>

                    <div id="usersList" class="users-accordion">
                        <div class="users-accordion-section" data-accordion-section="directores">
                            <div class="users-accordion-header" data-accordion-toggle="directores">
                                <div class="users-accordion-title">Directores</div>
                                <div class="users-accordion-right">
                                    <svg class="users-accordion-chevron" xmlns="http://www.w3.org/2000/svg" width="22"
                                        height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="m6 9 6 6 6-6" />
                                    </svg>
                                </div>
                            </div>
                            <div class="users-accordion-body" data-accordion-body="directores">
                                <div id="usersDirectoresList" class="users-accordion-list"></div>
                            </div>
                        </div>

                        <div class="users-accordion-section" data-accordion-section="profesores">
                            <div class="users-accordion-header" data-accordion-toggle="profesores">
                                <div class="users-accordion-title">Profesores</div>
                                <div class="users-accordion-right">
                                    <svg class="users-accordion-chevron" xmlns="http://www.w3.org/2000/svg" width="22"
                                        height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="m6 9 6 6 6-6" />
                                    </svg>
                                </div>
                            </div>
                            <div class="users-accordion-body" data-accordion-body="profesores">
                                <div id="usersProfesoresList" class="users-accordion-list"></div>
                            </div>
                        </div>

                        <div class="users-accordion-section" data-accordion-section="alumnos">
                            <div class="users-accordion-header" data-accordion-toggle="alumnos">
                                <div class="users-accordion-title">Alumnos</div>
                                <div class="users-accordion-right">
                                    <button type="button" id="usersVaciarAlumnosBtn"
                                        class="users-accordion-action users-clear-btn">Vaciar Lista</button>
                                    <svg class="users-accordion-chevron" xmlns="http://www.w3.org/2000/svg" width="22"
                                        height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="m6 9 6 6 6-6" />
                                    </svg>
                                </div>
                            </div>
                            <div class="users-accordion-body" data-accordion-body="alumnos">
                                <div id="usersAlumnosList" class="users-accordion-list"></div>
                            </div>
                        </div>
                    </div>
                </div>





                <div id="eventosInscriptosSection" style="display: none;">
                    <div id="eventosInscriptosList" class="users-accordion">
                        <div class="users-accordion-section open" data-accordion-section="inscriptos">
                            <div class="users-accordion-header" data-accordion-toggle="inscriptos">
                                <div class="users-accordion-title">Eventos</div>
                                <div class="users-accordion-right">
                                    <svg class="users-accordion-chevron" xmlns="http://www.w3.org/2000/svg" width="22"
                                        height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="m6 9 6 6 6-6" />
                                    </svg>
                                </div>
                            </div>
                            <div class="users-accordion-body" data-accordion-body="inscriptos">
                                <div id="eventosInscriptosItems" class="users-accordion-list"></div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Items List -->
                <div id="itemsList" class="items-list">
                    <!-- Skeletons showing by default on first load -->
                    <div class="item-card skeleton-card">
                        <div class="item-content">
                            <div class="skeleton skeleton-thumbnail"></div>
                            <div class="item-info">
                                <div class="skeleton skeleton-title"></div>
                                <div class="skeleton skeleton-meta"></div>
                            </div>
                        </div>
                        <div class="item-actions">
                            <div class="skeleton skeleton-action-btn"></div>
                            <div class="skeleton skeleton-action-btn"></div>
                        </div>
                    </div>
                    <div class="item-card skeleton-card">
                        <div class="item-content">
                            <div class="skeleton skeleton-thumbnail"></div>
                            <div class="item-info">
                                <div class="skeleton skeleton-title"></div>
                                <div class="skeleton skeleton-meta"></div>
                            </div>
                        </div>
                        <div class="item-actions">
                            <div class="skeleton skeleton-action-btn"></div>
                            <div class="skeleton skeleton-action-btn"></div>
                        </div>
                    </div>
                    <div class="item-card skeleton-card">
                        <div class="item-content">
                            <div class="skeleton skeleton-thumbnail"></div>
                            <div class="item-info">
                                <div class="skeleton skeleton-title"></div>
                                <div class="skeleton skeleton-meta"></div>
                            </div>
                        </div>
                        <div class="item-actions">
                            <div class="skeleton skeleton-action-btn"></div>
                            <div class="skeleton skeleton-action-btn"></div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    </div>

<!--<script src="/Crear-Noticias/Panel/panel.js?v=8"></script>
    <script src="/Crear-Noticias/header.js"></script> -->

    <!-- <script src="ripple-efect.js"></script> -->

    <!-- HTML del botón (antes de </body>) -->
    <button id="scrollToTop" class="scroll-to-top" aria-label="Volver arriba">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-linecap="round" stroke-linejoin="round">
            <polyline points="18 15 12 9 6 15"></polyline>
        </svg>
    </button>
</template>
