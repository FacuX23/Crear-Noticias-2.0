import { useModalStore } from './modal.js';
import LoginModal from './LoginModal.vue';
import { apiUrl } from './api.js';

// Toggle mobile menu y login modal
export function initHeader() {

    window.__loginModalManagedByHeader = true;

    const mobileMenuButton = document.getElementById('mobileMenuButton');
    const mobileNav = document.getElementById('mobileNav');

    let lastLoginOriginEl = null;

    // Mobile menu functionality
    if (mobileMenuButton && mobileNav) {
        mobileMenuButton.addEventListener('click', function () {
            mobileNav.classList.toggle('active');
        });

        // Close mobile menu when clicking outside
        document.addEventListener('click', function (event) {
            const isClickInsideMenu = mobileNav.contains(event.target);
            const isClickOnButton = mobileMenuButton.contains(event.target);

            if (!isClickInsideMenu && !isClickOnButton && mobileNav.classList.contains('active')) {
                mobileNav.classList.remove('active');
            }
        });

        // Close mobile menu when window is resized to desktop size
        window.addEventListener('resize', function () {
            if (window.innerWidth >= 768) {
                mobileNav.classList.remove('active');
            }
        });
    }

    // Login modal functionality (Flip estándar tipo morph desde el botón,
    // igual que Modal Simple/Configuración de la demo)
    function getBtnProps(el) {
        if (!el) return [null, null];
        return [el, {
            borderRadius: getComputedStyle(el).borderRadius,
            background: getComputedStyle(el).background,
            boxShadow: getComputedStyle(el).boxShadow,
        }];
    }

    function showLoginModal(originEl) {
        lastLoginOriginEl = originEl || lastLoginOriginEl || null;
        if (!LoginModal) return;

        // Check if user is already logged in
        const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
        if (isLoggedIn) {
            window.location.href = '/Crear-Noticias-2.0/admin';
            return;
        }

        try {
            const modalStore = useModalStore();
            const [el, props] = getBtnProps(lastLoginOriginEl);
            modalStore.open(LoginModal, { noAutoFocus: true }, 'login-modal-window', el, props);
        } catch (e) {
            console.error(e);
        }
    }

    function hideLoginModal() {
        const modalStore = useModalStore();
        modalStore.closeAll();
    }

    const PANEL_URL = import.meta.env.BASE_URL + 'panel';
    const HOME_URL = import.meta.env.BASE_URL;

    function hasSessionToken() {
        return !!sessionStorage.getItem('session_token');
    }

    function setPanelButtonLabel(button, label) {
        if (!button) return;

        const labeled = button.querySelector('[data-panel-label]');
        if (labeled) {
            labeled.textContent = label;
            return;
        }

        const textNodes = Array.from(button.childNodes).filter(n => n && n.nodeType === Node.TEXT_NODE);
        if (textNodes.length > 0) {
            const last = textNodes[textNodes.length - 1];
            last.textContent = ` ${label}`;
            return;
        }

        button.appendChild(document.createTextNode(` ${label}`));
    }

    function updatePanelButtonsUI() {
        const loggedLabel = 'Ir a panel de estudiante';
        const desktopLabel = hasSessionToken() ? loggedLabel : 'Iniciar sesión';
        // En móvil la barra inferior es angosta: texto corto.
        const mobileLabel = hasSessionToken() ? 'Panel' : 'Iniciar sesión';

        const desktopButtons = document.querySelectorAll('a.nav-button[href*="/panel"], a.nav-button[href*="/Panel"]');
        const mobileButtons = document.querySelectorAll('a.mobile-top-item[href*="/panel"], a.mobile-top-item[href*="/Panel"]');

        desktopButtons.forEach((button) => setPanelButtonLabel(button, desktopLabel));
        mobileButtons.forEach((button) => setPanelButtonLabel(button, mobileLabel));
    }

    // Handle clicks on "Ir a panel de estudiante" buttons
    function setupPanelButtons() {
        const panelButtons = document.querySelectorAll('a.nav-button[href*="/panel"], a.nav-button[href*="/Panel"], a.mobile-top-item[href*="/panel"], a.mobile-top-item[href*="/Panel"]');

        panelButtons.forEach(button => {
            if (button.hasAttribute('data-login-setup')) return;
            button.setAttribute('data-login-setup', 'true');

            button.addEventListener('click', function (e) {
                e.preventDefault();

                if (hasSessionToken()) {
                    window.location.href = PANEL_URL;
                    return;
                }

                showLoginModal(button);
            });
        });
    }

    // Setup panel buttons initially
    setupPanelButtons();
    updatePanelButtonsUI();
    window.refreshLoginButtons = updatePanelButtonsUI;

    // Re-evaluar etiquetas al cambiar el DOM (navegación SPA monta
    // botones nuevos con el texto hardcodeado del template).
    const observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
            if (mutation.type === 'childList') {
                setupPanelButtons();
                updatePanelButtonsUI();
            }
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // Old manual form handlers were removed as they are now handled by LoginModal.vue

    // Check if user is already logged in and tries to access panel directly
    function checkAuthForPanel() {
        const token = sessionStorage.getItem('session_token');
        const isPanelPage = window.location.pathname.toLowerCase().includes('/panel') ||
            window.location.pathname.includes('Panel.html');

        if (isPanelPage && !token) {
            // Redirect to home with login modal
            window.location.replace(`${HOME_URL}?login=required`);
            return;
        }

        // Check if token is still valid
        if (token && isPanelPage) {
            fetch(apiUrl('auth/check.php'), {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            })
                .then(response => {
                    if (!response.ok) {
                        // Token invalid, clear and redirect
                        sessionStorage.removeItem('session_token');
                        sessionStorage.removeItem('user_info');
                        sessionStorage.removeItem('token_expires');
                        window.location.replace(`${HOME_URL}?login=required`);
                    }
                })
                .catch(error => {
                    console.error('Auth check error:', error);
                    // On error, also redirect to login
                    sessionStorage.removeItem('session_token');
                    sessionStorage.removeItem('user_info');
                    sessionStorage.removeItem('token_expires');
                    window.location.replace(`${HOME_URL}?login=required`);
                });
        }
    }

    // Show login modal if URL has login=required
    if (window.location.search.includes('login=required')) {
        // Remove the parameter from URL
        window.history.replaceState({}, document.title, window.location.pathname);
        showLoginModal();
    }

    // Check auth for panel pages
    checkAuthForPanel();

    window.addEventListener('pageshow', function () {
        checkAuthForPanel();
        updatePanelButtonsUI();
    });
}