<script setup>
import { ref } from 'vue'
import { useModalStore } from './modal.js'
import { apiUrl, PANEL_URL } from './api.js'

const props = defineProps({
  // Modal props passed by the store can go here
})

const modalStore = useModalStore()
const email = ref('')
const password = ref('')
const loading = ref(false)
const errorMsg = ref('')
const emailError = ref(false)
const passwordError = ref(false)

function togglePasswordVisibility(id, btn) {
    const input = document.getElementById(id);
    if (!input) return;
    
    if (input.type === 'password') {
        input.type = 'text';
        btn.classList.add('is-visible');
    } else {
        input.type = 'password';
        btn.classList.remove('is-visible');
    }
}

async function handleLogin() {
    emailError.value = false
    passwordError.value = false
    errorMsg.value = ''
    
    if (!email.value || !password.value) {
        errorMsg.value = 'Por favor, completá todos los campos'
        if (!email.value) emailError.value = true
        if (!password.value) passwordError.value = true
        return
    }

    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)
    if (!isValidEmail) {
        errorMsg.value = 'Ingresá un correo válido'
        emailError.value = true
        return
    }
    
    loading.value = true
    
    try {
        const response = await fetch(apiUrl('auth/login.php'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email: email.value,
                password: password.value
            })
        });
        
        const data = await response.json();
        
        if (response.ok && data.success) {
            sessionStorage.setItem('session_token', data.token);
            sessionStorage.setItem('user_info', JSON.stringify(data.usuario));
            sessionStorage.setItem('token_expires', data.expira_en);

            if (typeof window.refreshLoginButtons === 'function') {
                try { window.refreshLoginButtons(); } catch (e) {}
            }
            window.location.href = PANEL_URL;
        } else {
            emailError.value = true
            passwordError.value = true
        }
    } catch (error) {
        console.error('Login error:', error);
        errorMsg.value = 'Error de conexión. Intentá de nuevo.';
    } finally {
        loading.value = false
    }
}
</script>

<template>
    <div class="login-container">
        <div class="login-card">
            <div class="login-header">
                <h2 class="login-title">Acceso al Panel</h2>
                <p class="login-subtitle">Ingresá tus datos para continuar</p>
            </div>
            
            <form @submit.prevent="handleLogin" class="login-form">
                <div class="form-group">
                    <label for="loginEmail" class="form-label">Correo electrónico</label>
                    <input 
                        v-model="email"
                        type="email" 
                        id="loginEmail" 
                        class="form-input"
                        :class="{ error: emailError }"
                        required
                        autocomplete="email"
                    >
                </div>
            
            <div class="form-group">
                <label for="loginPassword" class="form-label">Contraseña</label>
                <div class="password-field">
                    <input 
                        v-model="password"
                        type="password" 
                        id="loginPassword" 
                        class="form-input"
                        :class="{ error: passwordError }"
                        required
                        autocomplete="current-password"
                    >
                    <button type="button" class="password-toggle" aria-label="Mostrar u ocultar contraseña" @mousedown.prevent @click="togglePasswordVisibility('loginPassword', $event.currentTarget)">
                        <svg class="password-icon password-icon-show" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
                            <circle cx="12" cy="12" r="3"/>
                        </svg>
                        <svg class="password-icon password-icon-hide" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M10.733 5.076A10.744 10.744 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
                            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
                            <line x1="2" y1="2" x2="22" y2="22"/>
                            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/>
                        </svg>
                    </button>
                </div>
            </div>
            
            <div v-if="errorMsg" class="login-error">{{ errorMsg }}</div>
            
            <div class="login-actions">
                <button type="button" class="btn btn-secondary" @click="modalStore.closeAll()">
                    Cancelar
                </button>
                <button type="submit" class="btn btn-primary" :disabled="loading">
                    <span v-if="!loading">Ingresar</span>
                    <div v-else class="login-spinner">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-loader-circle mm-spinner" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                    </div>
                </button>
            </div>
        </form>
        </div>
    </div>
</template>

<style>
/* Login: estilos canonicos del componente (antes en home.css).
   Sin scoped a proposito: la ventana/backdrop los renderiza ModalHost,
   y el modal viaja por teleport a body en cualquier pagina. */
/* Modal de Login */
.login-modal {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 9999;
    display: none;
    align-items: center;
    justify-content: center;
    padding: 1rem;
}

.login-modal.active {
    display: flex;
}

.login-backdrop {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: rgba(0, 0, 0, 0.5);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
}

.login-container {
    position: relative;
    width: 100%;
    max-width: 400px;
}

.login-card {
    background: white;
    border-radius: 1rem;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
    overflow: hidden;
}

.login-header {
    padding: 2rem 2rem 1rem;
    text-align: center;
    border-bottom: 1px solid #f1f5f9;
}

.login-title {
    font-family: "Bricolage Grotesque", sans-serif;
    font-weight: 900;
    font-size: 1.5rem;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 0.5rem;
}

.login-subtitle {
    font-family: "Nunito", sans-serif;
    font-weight: 400;
    color: #64748b;
    font-size: 0.875rem;
}

.login-form {
    padding: 2rem;
}

@media (max-width: 768px) {

    /* el selector exacto es el que tenga backdrop-filter */
    .login-modal-backdrop,
    .modal-backdrop,
    .login-backdrop,
    .login-modal {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
    }
}

.form-group {
    margin-bottom: 1.5rem;
}

.form-label {
    display: block;
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
    margin-bottom: 0.5rem;
}

.form-input {
    width: 100%;
    padding: 0.75rem 1rem;
    border: 1px solid #d1d5db;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    transition: all 0.2s;
    background-color: white;
}

@keyframes error-vibration {
    0% {
        transform: translate(0)
    }

    20% {
        transform: translate(-5px)
    }

    40% {
        transform: translate(5px)
    }

    60% {
        transform: translate(-5px)
    }

    80% {
        transform: translate(5px)
    }

    to {
        transform: translate(0)
    }
}

.password-field {
    position: relative;
    width: 100%;
}

.password-field .form-input {
    padding-right: 3rem;
}

.password-toggle {
    position: absolute;
    right: 0.75rem;
    top: 50%;
    transform: translateY(-50%);
    border: 0;
    background: transparent;
    color: #64748b;
    cursor: pointer;
    padding: 0.25rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.password-toggle:hover {
    color: #334155;
}

.password-icon-hide {
    display: none;
}

.password-toggle.is-visible .password-icon-show {
    display: none;
}

.password-toggle.is-visible .password-icon-hide {
    display: inline;
}

.form-input:focus {
    outline: none;
    border-color: #2563eb;
}

.form-input::placeholder {
    color: #9ca3af;
}

.form-input.error {
    animation: error-vibration 0.3s;
    border-color: #ef4444;
    box-shadow: 0 0 0 1px #ef4444;
}

.login-error {
    background-color: #fef2f2;
    border: 1px solid #fecaca;
    color: #dc2626;
    padding: 0.75rem;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    margin-bottom: 1rem;
}

.login-actions {
    display: flex;
    gap: 1rem;
    margin-top: 1.5rem;
}

.login-modal-window .login-actions .btn {
    font-family: "Nunito", sans-serif;
    flex: 1;
    padding: 0.75rem 1rem;
    border-radius: 15px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
    border: none;
    font-size: 0.875rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
}

.btn-primary {
    background-color: #2563eb;
    color: white;
}

.btn-primary:hover:not(:disabled) {
    padding: 0.75rem 2.15rem;
    background-color: #1d4ed8;
}

.btn-primary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
}

.btn-secondary {
    background-color: #f1f5f9 !important;
    color: #475569;
    border: 2px solid #e5e7eb;
}

.btn-secondary2 {
    font-family: 'Nunito', sans-serif;
    font-weight: 700;
    color: #475569;
}

.btn-secondary2:hover {
    background-color: #f8fafc !important;
}

.btn-secondary:hover {
    padding: 0.75rem 2.15rem;
    background-color: #e2e8f0;
}

/* Wrapper: solo layout. La rotación va SOLO en el <svg> (.mm-spinner), antes
   se animaban wrapper + svg a la vez y el doble rotate lo dejaba temblando. */
.login-spinner {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #fff;
}

/* Spinner lucide. transform-box: fill-box + transform-origin: center hacen que
   gire sobre SU propio centro, sin depender del box del <svg>. Por eso el
   keyframe se llama mm-spin y no `spin`: `spin` está duplicado en varias hojas
   (home/noticias/eventos/panel) y una definición distinta lo dejaba quieto. */
.mm-spinner {
    transform-box: fill-box;
    transform-origin: center;
    animation: mm-spin 0.9s linear infinite;
}

@keyframes mm-spin {
    from {
        transform: rotate(0deg);
    }

    to {
        transform: rotate(360deg);
    }
}

.login-help {
    padding: 1rem 2rem;
    background-color: #f8fafc;
    border-top: 1px solid #f1f5f9;
}

.help-text {
    font-size: 0.75rem;
    color: #64748b;
    line-height: 1.5;
}

.help-text strong {
    color: #374151;
}

/* Responsive */
@media (max-width: 640px) {
    .login-modal {
        padding: 0.5rem;
    }

    .login-container {
        max-width: 100%;
    }

    .login-header,
    .login-form {
        padding: 1.5rem;
    }

    .login-help {
        padding: 1rem 1.5rem;
    }

    .login-actions {
        flex-direction: column;
    }
}

.host-backdrop .modal-window.login-modal-window {
    width: 100%;
    max-width: 400px;
    min-width: 0;
    max-height: calc(100vh - 48px);
    box-sizing: border-box;
    background: white;
    border-radius: 1rem;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
    overflow: auto;
    overscroll-behavior: contain;
}

.host-backdrop .modal-window.login-modal-window > .login-container {
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
}

@media (max-width: 640px) {
    .host-backdrop .modal-window.login-modal-window {
        max-width: calc(100vw - 32px);
    }
}
</style>
