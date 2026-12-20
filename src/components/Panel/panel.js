import { API_BASE, HOME_URL } from '../api.js';
import { useModalStore } from '../modal.js';
import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';

gsap.registerPlugin(CustomEase);
// cubic-bezier(0.34, 1.56, 0.64, 1): el rebote clásico al abrir el desplegable.
const EASE_SELECT_BOUNCE = CustomEase.create('selectBounce', 'M0,0 C0.33,1.7 0.64,1 1,1');
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import DeleteConfirmModal from './DeleteConfirmModal.vue';
import AccountModal from './AccountModal.vue';
import FormModal from './FormModal.vue';
import CalendarModal from './CalendarModal.vue';
import TimeDialModal from './TimeDialModal.vue';

// Abre una confirmación de borrado en el motor GSAP con morph desde el botón.
// Mismo look y MISMO tamaño que el overlay legacy (22rem via 'delete-confirm').
function openDeleteConfirm({ title, message, originEl, onConfirm, absolute = false }) {
    const store = useModalStore();
    const id = store.open(DeleteConfirmModal, {
        title,
        message,
        ...(absolute ? { absolute: true } : {}),
        onConfirm: () => {
            store.close(id);
            if (typeof onConfirm === 'function') onConfirm();
        },
    }, 'delete-confirm', originEl || null);
    return id;
}

// Estado global
let activeTab = 'noticias';
let noticiasData = [];
let eventosData = [];
let usuariosData = [];
let editingItem = null;
let formData = {};
let isSaving = false;
let isUploading = false;
let isLoading = false;
let formOriginElement = null;
let deletePendingId = null;
let deleteOriginElement = null;
let deleteUserPendingId = null;
let deleteUserOriginElement = null;
let vaciarAlumnosOriginElement = null;
let uploadXhr = null;
let uploadCancelled = false;
let uploadTarget = 0;
let uploadShown = 0;
let uploadRaf = 0;
let uploadLast = 0;

let richEditor = null;

function paintUploadProgress(value) {
    const n = Number(value);
    const v = Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));
    const el = document.getElementById('uploadingPercent');
    if (el) el.textContent = `${Math.round(v)}%`;
}

function uploadProgressTick(now) {
    const dt = uploadLast ? now - uploadLast : 16;
    uploadLast = now;
    // k depende del tiempo, no del frame: mismo seguimiento a cualquier Hz.
    // TAU alto a propósito: los eventos de progreso llegan en ráfagas y con
    // un TAU corto cada ráfaga se asentaba rápido y esperaba a la siguiente,
    // lo que se veía como escalones. Así los planeos se encadenan en un solo
    // movimiento continuo, con apenas ~1/6s de retraso respecto al real.
    const k = 1 - Math.exp(-dt / 170);
    const diff = uploadTarget - uploadShown;
    // Umbral mínimo: el salto final al objetivo es de centésimas de píxel,
    // invisible, en vez del 0.4% de antes (~1.6px, se notaba).
    if (Math.abs(diff) < 0.05) {
        uploadShown = uploadTarget;
        paintUploadProgress(uploadShown);
        uploadRaf = 0;
        uploadLast = 0;
        return;
    }
    uploadShown += diff * k;
    paintUploadProgress(uploadShown);
    uploadRaf = requestAnimationFrame(uploadProgressTick);
}

function followUploadProgress(value) {
    const n = Number(value);
    uploadTarget = Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));
    if (!uploadRaf) {
        uploadLast = 0;
        uploadRaf = requestAnimationFrame(uploadProgressTick);
    }
}

function resetUploadProgress() {
    if (uploadRaf) cancelAnimationFrame(uploadRaf);
    uploadRaf = 0;
    uploadLast = 0;
    uploadTarget = 0;
    uploadShown = 0;
    paintUploadProgress(0);
}

function stopUploadProgress() {
    if (uploadRaf) cancelAnimationFrame(uploadRaf);
    uploadRaf = 0;
    uploadLast = 0;
}

function settleUploadProgress() {
    return new Promise((resolve) => {
        const started = Date.now();
        const check = () => {
            // Margen amplio: con el TAU más lento el planeo final a 100%
            // tarda más; cortarlo antes se vería como un salto al ocultar.
            if (!uploadRaf || Math.abs(uploadTarget - uploadShown) < 0.05 || Date.now() - started > 1500) {
                resolve();
                return;
            }
            requestAnimationFrame(check);
        };
        check();
    });
}

function uploadFileWithProgress(file, token, onProgress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        uploadXhr = xhr;
        xhr.open('POST', `${API_BASE}/media/upload.php`, true);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.responseType = 'json';

        if (xhr.upload && typeof xhr.upload.addEventListener === 'function') {
            xhr.upload.addEventListener('progress', (e) => {
                if (e && e.lengthComputable) onProgress(e.loaded, e.total);
            });
        }

        xhr.addEventListener('load', () => {
            uploadXhr = null;
            let json = xhr.response;
            if (typeof json === 'string') {
                try { json = JSON.parse(json); } catch (err) { json = {}; }
            }
            if (xhr.status >= 200 && xhr.status < 300 && json && json.success && json.url) {
                resolve(json);
            } else {
                reject(new Error((json && json.error) || 'Error al subir el archivo'));
            }
        });
        xhr.addEventListener('error', () => {
            uploadXhr = null;
            reject(new Error('Error al subir el archivo'));
        });
        xhr.addEventListener('abort', () => {
            uploadXhr = null;
            const err = new Error('Subida cancelada');
            err.name = 'AbortError';
            reject(err);
        });

        const form = new FormData();
        form.append('file', file);
        xhr.send(form);
    });
}

function cancelFileUpload() {
    uploadCancelled = true;
    if (uploadXhr) {
        try { uploadXhr.abort(); } catch (err) {}
        uploadXhr = null;
    }
    stopUploadProgress();
}

window.cancelFileUpload = cancelFileUpload;

// Escuchar la tecla Escape para cerrar modales activos
window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
        // Si hay más de una modal apilada (p. ej. el calendario abierto encima
        // del formulario), el Escape lo maneja ModalHost sobre la de arriba.
        // Acá solo se cierran las modales propias del panel cuando son la única.
        let stacked = 0;
        try { stacked = useModalStore().stack.filter(m => !m.closing).length; } catch (e) { stacked = 0; }
        if (stacked > 0) return;

        // Cerrar formulario de creación/edición
        const formContainer = document.getElementById('formContainer');
        if (formContainer && formContainer.classList.contains('active')) {
            if (typeof cancelFileUpload === 'function') {
                cancelFileUpload();
            }
            if (typeof closeForm === 'function') {
                closeForm(event);
            }
        }

        // La modal de cuenta la cierra el host (ModalHost) con Escape.
        // Cerrar modal de eliminación (noticia/evento)
        const deleteModal = document.getElementById('deleteModal');
        if (deleteModal && deleteModal.classList.contains('active')) {
            if (typeof window.closeDeleteModal === 'function') {
                window.closeDeleteModal();
            } else if (typeof closeDeleteModal === 'function') {
                closeDeleteModal();
            }
        }

        // Cerrar modal de eliminación (usuario)
        const deleteUserModal = document.getElementById('deleteUserModal');
        if (deleteUserModal && deleteUserModal.classList.contains('active')) {
            if (typeof window.closeDeleteUserModal === 'function') {
                window.closeDeleteUserModal();
            } else if (typeof closeDeleteUserModal === 'function') {
                closeDeleteUserModal();
            }
        }
    }
});

function renderSkeletons() {
    if (!isLoading) return;

    if (activeTab === 'usuarios') {
        const directoresList = document.getElementById('usersDirectoresList');
        const profesoresList = document.getElementById('usersProfesoresList');
        const alumnosList = document.getElementById('usersAlumnosList');

        const skeletonHtml = `
            <div class="users-row">
                <div class="users-row-info" style="width: 100%;">
                    <div class="skeleton skeleton-user-title"></div>
                    <div class="skeleton skeleton-user-meta"></div>
                </div>
                <div class="users-row-actions">
                    <div class="skeleton skeleton-user-action"></div>
                </div>
            </div>
            <div class="users-row">
                <div class="users-row-info" style="width: 100%;">
                    <div class="skeleton skeleton-user-title"></div>
                    <div class="skeleton skeleton-user-meta"></div>
                </div>
                <div class="users-row-actions">
                    <div class="skeleton skeleton-user-action"></div>
                </div>
            </div>
        `;

        if (directoresList) directoresList.innerHTML = skeletonHtml;
        if (profesoresList) profesoresList.innerHTML = skeletonHtml;
        if (alumnosList) alumnosList.innerHTML = skeletonHtml;
    } else {
        const itemsList = document.getElementById('itemsList');
        if (itemsList) {
            itemsList.innerHTML = `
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
            `;
        }
    }
}

const STORAGE_KEYS = {
    noticias: 'crearNoticias_data_noticias',
    eventos: 'crearNoticias_data_eventos'
};

// =============================================
// DRAFT STORAGE — persiste borradores en localStorage
// =============================================
const DraftStorage = {
    PREFIX: 'panel_draft_',

    key(name) { return this.PREFIX + name; },

    save(name, data) {
        try { localStorage.setItem(this.key(name), JSON.stringify(data)); } catch (e) { }
    },

    load(name) {
        try {
            const raw = localStorage.getItem(this.key(name));
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    },

    clear(name) {
        try { localStorage.removeItem(this.key(name)); } catch (e) { }
    },

    exists(name) {
        try { return localStorage.getItem(this.key(name)) !== null; } catch (e) { return false; }
    }
};

// --- Form draft (Noticias / Eventos) ---

let _formDraftDebounce = null;

function getFormDraftKey() {
    const id = editingItem ? `edit_${editingItem.id}` : 'new';
    return `form_${activeTab}_${id}`;
}

function stripHtml(html) {
    return String(html || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
}

function isSameAsOriginal(d) {
    if (!editingItem) return false;

    const sameTitle = String(d.titulo || '').trim() === String(editingItem.titulo || '').trim();
    const sameContent = stripHtml(d.contenido || d.descripcion || '') === stripHtml(editingItem.contenido || editingItem.descripcion || '');

    const currentMedia = (Array.isArray(d.media_items) ? d.media_items : [])
        .filter(m => m && m.url && !m.url.startsWith('blob:'))
        .map(m => m.url).sort().join(',');
    const originalMedia = (Array.isArray(editingItem.media_items) ? editingItem.media_items : [])
        .filter(m => m && m.url)
        .map(m => m.url).sort().join(',');
    const sameMedia = currentMedia === originalMedia;

    return sameTitle && sameContent && sameMedia;
}

function saveFormDraft() {
    if (_formDraftDebounce) clearTimeout(_formDraftDebounce);
    _formDraftDebounce = setTimeout(() => {
        syncFormDataFromInputs();
        const d = { ...formData };
        if (Array.isArray(d.media_items)) {
            d.media_items = d.media_items.filter(m =>
                m && m.type && m.url &&
                !m.url.startsWith('blob:') &&
                (m.url.startsWith('/') || /^https?:\/\//i.test(m.url))
            );
        }

        // Form vacío → borrar draft
        const hasTitle = String(d.titulo || '').trim().length > 0;
        const hasContent = stripHtml(d.contenido || d.descripcion || '').length > 0;
        const hasMedia = Array.isArray(d.media_items) && d.media_items.length > 0;
        if (!hasTitle && !hasContent && !hasMedia) {
            DraftStorage.clear(getFormDraftKey());
            return;
        }

        // Contenido idéntico al original → borrar draft
        if (isSameAsOriginal(d)) {
            DraftStorage.clear(getFormDraftKey());
            return;
        }

        d.__editingItemId = editingItem ? editingItem.id : null;
        DraftStorage.save(getFormDraftKey(), d);
    }, 600);
}

function clearFormDraft() {
    if (_formDraftDebounce) clearTimeout(_formDraftDebounce);
    DraftStorage.clear(getFormDraftKey());
}

function restoreFormDraftIfExists() {
    const draft = DraftStorage.load(getFormDraftKey());
    if (!draft) return false;

    const hasTitle = String(draft.titulo || '').trim().length > 0;
    const hasContent = stripHtml(draft.contenido || draft.descripcion || '').length > 0;
    if (!hasTitle && !hasContent) return false;

    const serverMediaItems = Array.isArray(formData.media_items) ? [...formData.media_items] : [];
    Object.assign(formData, draft);

    // Para edición: conservar media del servidor + agregar media nueva del borrador sin duplicar
    if (editingItem) {
        const draftNewMedia = (Array.isArray(draft.media_items) ? draft.media_items : []).filter(m =>
            m && m.url && !serverMediaItems.some(s => s && s.url === m.url)
        );
        formData.media_items = [...serverMediaItems, ...draftNewMedia];
    }

    return true;
}

function setupFormDraftAutosave() {
    const fieldIds = ['inputTitulo', 'inputContenido', 'inputDias', 'inputFecha', 'inputHora', 'inputLugar', 'checkDiasVisibilidad'];
    fieldIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        // Evitar listeners duplicados
        el.removeEventListener('input', saveFormDraft);
        el.removeEventListener('change', saveFormDraft);
        el.addEventListener('input', saveFormDraft);
        el.addEventListener('change', saveFormDraft);
    });
    // Quill rich editor -> TipTap (evento 'update')
    if (richEditor) {
        try {
            richEditor.off('update', saveFormDraft);
            richEditor.on('update', saveFormDraft);
        } catch (e) {
            // noop
        }
    }
}

// --- User form draft (Gestión de Usuarios) ---

let _userFormDraftDebounce = null;

function saveUserFormDraft() {
    if (_userFormDraftDebounce) clearTimeout(_userFormDraftDebounce);
    _userFormDraftDebounce = setTimeout(() => {
        const draft = {
            usuario: document.getElementById('userNuevoUsuario')?.value || '',
            email: document.getElementById('userNuevoEmail')?.value || '',
            rol: document.getElementById('userNuevoRol')?.value || 'alumno',
            ciclo: document.getElementById('userNuevoCiclo')?.value || ''
        };
        if (draft.usuario || draft.email) {
            DraftStorage.save('create_user', draft);
        } else {
            DraftStorage.clear('create_user');
        }
    }, 500);
}

function restoreUserFormDraft() {
    const draft = DraftStorage.load('create_user');
    if (!draft) return;
    const u = document.getElementById('userNuevoUsuario');
    const e = document.getElementById('userNuevoEmail');
    const r = document.getElementById('userNuevoRol');
    const c = document.getElementById('userNuevoCiclo');
    if (u && draft.usuario) u.value = draft.usuario;
    if (e && draft.email) e.value = draft.email;
    if (r && draft.rol) r.value = draft.rol;
    if (c && draft.ciclo) c.value = draft.ciclo;

    // Sync custom dropdown
    syncCustomRolSelect();

    if ((draft.usuario || draft.email) && window.fireToast) {
        window.fireToast('info', 'Borrador restaurado', 'Tenías datos del formulario de usuario guardados.');
    }
}

function syncCustomRolSelect() {
    const select = document.getElementById('userNuevoRol');
    const triggerText = document.getElementById('customRolText');
    const options = document.querySelectorAll('.custom-select-option');
    if (!select || !triggerText) return;

    const value = select.value || 'alumno';

    let matchedText = 'Alumno';
    options.forEach(opt => {
        const val = opt.getAttribute('data-value');
        if (val === value) {
            opt.classList.add('selected');
            matchedText = opt.textContent;
        } else {
            opt.classList.remove('selected');
        }
    });

    triggerText.textContent = matchedText;
}

function setupCustomRolSelect() {
    const wrapper = document.getElementById('customRolWrapper');
    const trigger = document.getElementById('customRolTrigger');
    const optionsContainer = document.getElementById('customRolOptions');
    const select = document.getElementById('userNuevoRol');
    if (!wrapper || !trigger || !optionsContainer || !select) return;

    let isOpen = false;

    trigger.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isOpen) {
            closeCustomSelect();
        } else {
            openCustomSelect();
        }
    });

    // Animación con GSAP: la lista se despliega hacia abajo desde el borde
    // inferior del select (transformOrigin 'top center'), con un rebote corto
    // al abrir. El select queda como "ancla" y la lista crece encima de él.
    function openCustomSelect() {
        isOpen = true;
        wrapper.classList.add('active');
        gsap.killTweensOf(optionsContainer);
        gsap.set(optionsContainer, { display: 'block', visibility: 'visible' });
        gsap.fromTo(optionsContainer,
            { opacity: 0, scaleY: 0 },
            {
                opacity: 1,
                scaleY: 1,
                duration: 0.34,
                ease: EASE_SELECT_BOUNCE,
                transformOrigin: 'top center',
                overwrite: true,
            }
        );
    }

    function closeCustomSelect() {
        isOpen = false;
        wrapper.classList.remove('active');
        gsap.killTweensOf(optionsContainer);
        gsap.to(optionsContainer, {
            opacity: 0,
            scaleY: 0,
            duration: 0.16,
            ease: 'power2.in',
            transformOrigin: 'top center',
            overwrite: true,
            onComplete() {
                if (!isOpen) {
                    gsap.set(optionsContainer, { visibility: 'hidden', display: 'none' });
                }
            },
        });
    }

    optionsContainer.querySelectorAll('.custom-select-option').forEach(option => {
        option.addEventListener('click', function (e) {
            e.stopPropagation();
            const val = this.getAttribute('data-value');

            select.value = val;
            select.dispatchEvent(new Event('change'));
            select.dispatchEvent(new Event('input'));

            syncCustomRolSelect();
            closeCustomSelect();
        });
    });

    document.addEventListener('click', function () {
        if (isOpen) {
            closeCustomSelect();
        }
    });

    syncCustomRolSelect();
}

// Stepper numérico reutilizable (días de visibilidad, ciclo lectivo, ...).
// Cada .dias-stepper declara sus límites con data-min / data-max / data-fallback.
// Mueve el input y dispara 'input', así el hint, el borrador y formData se
// actualizan solos sin lógica duplicada.
function setupNumberSteppers(root) {
    const scope = root || document;
    scope.querySelectorAll('.dias-stepper').forEach((stepper) => {
        if (stepper.hasAttribute('data-step-setup')) return;
        const input = stepper.querySelector('input[type="number"]');
        if (!input) return;
        stepper.setAttribute('data-step-setup', 'true');

        // Ojo: Number(null) === 0 (no NaN), asi que un atributo ausente
        // terminaba con lo=hi=0 y el stepper siempre iba a 0.
        const readNum = (attr) => {
            const raw = stepper.getAttribute(attr);
            if (raw === null || String(raw).trim() === '') return NaN;
            const n = Number(raw);
            return Number.isFinite(n) ? n : NaN;
        };
        const lo = (() => { const n = readNum('data-min'); return Number.isFinite(n) ? n : 1; })();
        const hi = (() => { const n = readNum('data-max'); return Number.isFinite(n) ? n : 999; })();
        const fb = (() => { const n = readNum('data-fallback'); return Number.isFinite(n) ? n : lo; })();

        // Presionar y mantener repite rápido: primer paso al bajar, tras
        // HOLD_DELAY arranca el auto-repeat cada HOLD_RATE ms.
        const HOLD_DELAY = 380;
        const HOLD_RATE = 70;

        stepper.querySelectorAll('[data-dias-step]').forEach((btn) => {
            const delta = Number(btn.getAttribute('data-dias-step')) || 0;
            if (!delta) return;

            const step = () => {
                if (input.disabled) return;
                const actual = Number.parseInt(input.value, 10);
                const base = Number.isFinite(actual) ? actual : fb;
                const siguiente = Math.min(hi, Math.max(lo, base + delta));
                if (siguiente === base) return;
                input.value = String(siguiente);
                input.dispatchEvent(new Event('input', { bubbles: true }));
            };

            let holdTimer = 0;
            let repeatTimer = 0;
            let lastPointerAt = 0;

            const stopRepeat = () => {
                if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; }
                if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = 0; }
            };

            btn.addEventListener('pointerdown', (e) => {
                if (e.button !== undefined && e.button !== 0) return;
                // Evita seleccionar texto mientras se mantiene apretado.
                if (typeof e.preventDefault === 'function') e.preventDefault();
                lastPointerAt = Date.now();
                step();

                stopRepeat();
                holdTimer = setTimeout(() => {
                    repeatTimer = setInterval(step, HOLD_RATE);
                }, HOLD_DELAY);

                // Soltar fuera del botón también frena (una sola vez).
                const onRelease = () => {
                    stopRepeat();
                    window.removeEventListener('pointerup', onRelease);
                    window.removeEventListener('pointercancel', onRelease);
                };
                window.addEventListener('pointerup', onRelease, { once: true });
                window.addEventListener('pointercancel', onRelease, { once: true });
            });

            btn.addEventListener('pointerleave', stopRepeat);
            btn.addEventListener('pointercancel', stopRepeat);

            // Teclado (Enter/Espacio): llega por click sin pointerdown previo.
            btn.addEventListener('click', () => {
                if (Date.now() - lastPointerAt < 600) return;
                step();
            });
        });
    });
}

function setupUserFormDraftAutosave() {
    const fieldIds = ['userNuevoUsuario', 'userNuevoEmail', 'userNuevoRol', 'userNuevoCiclo'];
    fieldIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el || el.hasAttribute('data-draft-listener')) return;
        el.setAttribute('data-draft-listener', 'true');
        el.addEventListener('input', saveUserFormDraft);
        el.addEventListener('change', saveUserFormDraft);
    });
}

// --- Account modal draft ---

function setupAccountModalDraft() {
    const modal = document.getElementById('accountModal');
    if (!modal) return;

    // Guardar mientras el usuario escribe
    document.addEventListener('input', function (e) {
        if (e.target && e.target.id === 'nombreUsuario') {
            const val = String(e.target.value || '').trim();
            if (val) {
                DraftStorage.save('account_nombre', { nombre: val });
            } else {
                DraftStorage.clear('account_nombre');
            }
        }
    });

    // Restaurar borrador cuando el modal se abre (observa cambio de clase .active)
    const observer = new MutationObserver(() => {
        if (modal.classList.contains('active')) {
            const draft = DraftStorage.load('account_nombre');
            if (!draft || !draft.nombre) return;
            const input = document.getElementById('nombreUsuario');
            if (input && input.value !== draft.nombre) {
                input.value = draft.nombre;
                setTimeout(() => {
                    if (window.fireToast) {
                        window.fireToast('info', 'Borrador restaurado', 'Tenías un nombre guardado sin guardar.');
                    }
                }, 350);
            }
        }
    });
    observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
}

const MEDIA_DB_NAME = 'crearNoticias_media_db';
const MEDIA_DB_VERSION = 1;
const MEDIA_STORE_NAME = 'media_files';

const mediaUrlCache = new Map();

// Proporción natural de cada archivo, CLAVEADA POR URL y a nivel de módulo.
// Tiene que vivir acá afuera: la galería se re-renderiza entera en cada cambio
// (borrar una imagen, subir un archivo, cambiar de pestaña) y si el Map se
// creara dentro del render se recrearía vacío cada vez, sin cachear nada.
const mediaAspectCache = new Map();

// Tarjetas ya montadas, por tipo+URL. Permite un render incremental: al
// borrar un archivo se reutiliza la tarjeta de los que siguen, en vez de
// recrearla. Antes el re-render completo destruía cada <video> y lo volvía a
// crear, así que al borrar una imagen el video reiniciaba desde el frame 0.
const mediaCardNodes = new Map();

// Pausa los videos de la galería. Hace falta desde que las tarjetas se
// reutilizan entre renders: al cerrar el modal los nodos siguen vivos, así que
// sin esto el audio seguiría sonando detrás del formulario.
function pauseAllMediaVideos() {
    mediaCardNodes.forEach((cell) => {
        const v = cell.querySelector('video');
        if (v && typeof v.pause === 'function') {
            try { v.pause(); } catch (e) { }
        }
    });
}

function togglePasswordVisibility(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const nextType = input.type === 'password' ? 'text' : 'password';
    input.type = nextType;

    if (btn && btn.classList) {
        btn.classList.toggle('is-visible', nextType === 'text');
    }
}

window.togglePasswordVisibility = togglePasswordVisibility;

function openMediaDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
        req.onupgradeneeded = function () {
            const db = req.result;
            if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
                db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
        };
        req.onsuccess = function () {
            resolve(req.result);
        };
        req.onerror = function () {
            reject(req.error);
        };
    });
}

function addMediaRecord({ blob, type, name }) {
    return openMediaDb().then((db) => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
            const store = tx.objectStore(MEDIA_STORE_NAME);
            const req = store.add({ blob, type, name, created_at: Date.now() });
            req.onsuccess = function () {
                resolve(req.result);
            };
            req.onerror = function () {
                reject(req.error);
            };
        });
    });
}

function getMediaRecordById(id) {
    return openMediaDb().then((db) => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
            const store = tx.objectStore(MEDIA_STORE_NAME);
            const req = store.get(Number(id));
            req.onsuccess = function () {
                resolve(req.result || null);
            };
            req.onerror = function () {
                reject(req.error);
            };
        });
    });
}

async function getObjectUrlForStorageId(storageId) {
    if (storageId == null) return '';
    const key = String(storageId);
    if (mediaUrlCache.has(key)) return mediaUrlCache.get(key);
    try {
        const record = await getMediaRecordById(storageId);
        if (!record || !record.blob) return '';
        const url = URL.createObjectURL(record.blob);
        mediaUrlCache.set(key, url);
        return url;
    } catch (e) {
        return '';
    }
}

// Inicializar
export function initPanel() {
    ensureSileoReady();
    initRichEditor();
    setupEventListeners();
    setupUsersUi();
    updateMobileNavGrid();
    // Al re-entrar al panel siempre arranca en Noticias.
    activeTab = 'noticias';
    // Asegurar secciones visibles correctas (fix para quedar en "Gestión de Usuarios"
    // al volver). No tocar el layout del empty-state.
    try { hideUsersSection(); } catch (e) {}
    try { hideEventosInscriptosSection(); } catch (e) {}
    loadData();
    setupAccountModalDraft();
    setupCustomRolSelect();
    // Stepper del ciclo lectivo (vive en el panel, no en la modal del form).
    setupNumberSteppers();
    // Sincronizar cabecera/botones con el tab real sin depender del delay
    // del switchTab (el contenido ya se renderiza via loadData->renderItems).
    try {
        const ct = document.getElementById('contentTitle');
        const cs = document.getElementById('contentSubtitle');
        const abt = document.getElementById('addBtnText');
        const ab = document.getElementById('addBtn');
        if (ct) ct.textContent = 'Gestión de Noticias';
        if (cs) cs.textContent = 'Bienvenido';
        if (abt) abt.textContent = 'Agregar Noticia';
        if (ab) ab.style.display = '';
        document.querySelectorAll('.sidebar-nav-item[data-tab], .mobile-top-item[data-tab], .mobile-bottom-item[data-tab]').forEach(b => {
            const t = b.dataset.tab;
            if (!t) return;
            b.classList.toggle('active', t === 'noticias');
        });
    } catch (e) {}
}


window.openCuentaModalLegacy = function(originEl) {
    const rawContent = `
        <button class="modal-close-btn" data-modal-close type="button"
            aria-label="Cerrar">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        </button>
        <div class="modal-header">
            <div class="modal-icon-wrapper">
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"
                    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                    stroke-linejoin="round">
                    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                </svg>
            </div>
            <div>
                <h2 class="modal-title">Mi Cuenta</h2>
                <p class="modal-subtitle">Gestiona tu informaci\u00f3n personal</p>
            </div>
        </div>
        <div class="modal-form">
            <div class="form-group">
                <label class="form-label">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                        stroke-linejoin="round">
                        <rect width="20" height="16" x="2" y="4" rx="2"></rect>
                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
                    </svg>
                    Correo electr\u00f3nico
                </label>
                <div class="form-input-readonly" id="userEmail">usuario@ejemplo.com</div>
                <p class="form-hint">Este campo no se puede modificar</p>
            </div>
            <div class="form-group">
                <label class="form-label">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                        stroke-linejoin="round">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                    Nombre
                </label>
                <input type="text" id="nombreUsuario" class="form-input"
                    placeholder="Ingresa tu nombre de usuario"
                    onkeydown="if(event.key === 'Enter') { event.preventDefault(); saveAccountChanges(); }" />
                <p class="form-hint">Este nombre aparecer\u00e1 en tus publicaciones</p>
            </div>
            <div class="form-group">
                <label class="form-label">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                        stroke-linejoin="round" class="lucide lucide-user-icon lucide-user">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                    </svg>
                    Tipo de usuario
                </label>
                <div class="form-input-readonly" id="userTipo">-</div>
                <p class="form-hint">Este campo no se puede modificar</p>
            </div>
        </div>
        <div class="modal-buttons">
            <button class="btn-cancel" data-modal-close>
                Cancelar
            </button>
            <button class="btn-save" onclick="saveAccountChanges()">
                <svg id="saveSpinner" class="lucide lucide-loader-circle mm-spinner" xmlns="http://www.w3.org/2000/svg" width="16" height="16"
                    viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                    stroke-linecap="round" stroke-linejoin="round" style="display: none;">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                </svg>
                Guardar cambios
            </button>
        </div>
    `;

    // MISMO MOTOR que crear noticias / vaciar lista (ModalHost): la ventana
    // del host va transparente (noStyle, igual que esas modales) y la card
    // visible es tu .form-card de Panel/styles.css. Tamaño 'cuenta' = 28rem
    // como tu .modal-container original (regla en Panel/styles.css).
    const host = (typeof window !== 'undefined' && window.modalManager)
        || (typeof modalManager !== 'undefined' ? modalManager : null);
    if (!host) return;
    const origin = originEl || document.getElementById('accountBtn') || null;
    const modalId = host.open(`<div class="form-card">${rawContent}</div>`, { noStyle: true }, 'cuenta', origin);

    // Montaje con alcance al window recién creado: el sidebar ya tiene un
    // #userEmail y getElementById global pegaría en el nodo equivocado.
    // renderModal inserta el HTML de forma sincrónica, así que ya está en DOM.
    try {
        const win = document.querySelector(`[data-modal-id="${modalId}"] .modal-window`);
        const root = win || document;
        let userInfo = null;
        try { userInfo = JSON.parse(sessionStorage.getItem('user_info') || 'null'); } catch(e){}

        const emailEl = root.querySelector('#userEmail');
        const nameInput = root.querySelector('#nombreUsuario');
        const roleEl = root.querySelector('#userTipo');

        if(userInfo) {
            const displayName = (userInfo.nombre || userInfo.usuario || '');
            const draft = DraftStorage.load('account_nombre');
            const finalName = (draft && draft.nombre) ? draft.nombre : displayName;

            if (emailEl) emailEl.textContent = userInfo.email || userInfo.correo || '-';
            if (nameInput) nameInput.value = finalName;

            const roleRaw = (userInfo.rol || '').trim().toLowerCase();
            const roleLabel = roleRaw === 'alumno' ? 'Alumno' : (roleRaw === 'director' ? 'Director' : (roleRaw ? roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1) : '-'));
            if (roleEl) roleEl.textContent = roleLabel;
        }

        // Setup autosave
        if (nameInput && !nameInput.hasAttribute('data-autosave-setup')) {
            nameInput.setAttribute('data-autosave-setup', 'true');
            nameInput.addEventListener('input', function(e) {
                const val = e.target.value.trim();
                if (val) {
                    DraftStorage.save('account_nombre', { nombre: val });
                } else {
                    DraftStorage.clear('account_nombre');
                }
            });
        }
    } catch(e) {}

};

// Puente al motor GSAP (reemplaza al modalManager muerto): abre AccountModal
// con morph desde el botón. Tamaño 'cuenta' = pantalla completa.
window.openCuentaModal = function(originEl) {
    const store = useModalStore();
    const origin = originEl || document.getElementById('accountBtn') || null;
    return store.open(AccountModal, { noAutoFocus: true }, 'cuenta', origin);
};

// ═══ Calendario de inputFecha ═══════════════════════════════════════════════
// El input es el único elemento visible: usa la clase .form-input del panel, así
// que comparte tipografía y estilos con el resto de los campos. Muestra la fecha
// formateada (dd/mm/aaaa) y guarda el ISO (YYYY-MM-DD) que espera la API en
// dataset.iso, porque un input de texto no puede mostrar dos valores a la vez.
function formatFechaIso(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    return `${m[3]}/${m[2]}/${m[1]}`;
}

function setFechaValue(iso) {
    const input = document.getElementById('inputFecha');
    if (!input) return;
    const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? String(iso) : '';
    input.dataset.iso = clean;
    input.value = clean ? formatFechaIso(clean) : '';
}

// Lee SIEMPRE el ISO, nunca el texto formateado que muestra el input.
function readFechaIso() {
    const input = document.getElementById('inputFecha');
    if (!input) return '';
    return input.dataset.iso || '';
}

// ═══ Dial de hora (inputHora) ══════════════════════════════════════════════
// El input muestra la hora en 12h (como el dial, con AM/PM) y guarda el "HH:MM"
// en 24h en dataset.hora, que es el formato que espera la API.
function formatHora12(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
    if (!m) return '';
    let h = Number(m[1]);
    if (!Number.isFinite(h) || h < 0 || h > 23) return '';
    const mm = m[2];
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${mm} ${suffix}`;
}

function setHoraValue(hhmm) {
    const input = document.getElementById('inputHora');
    if (!input) return;
    const clean = /^\d{1,2}:\d{2}$/.test(String(hhmm || '')) ? String(hhmm) : '';
    input.dataset.hora = clean;
    input.value = clean ? formatHora12(clean) : '';
}

function readHora24() {
    const input = document.getElementById('inputHora');
    if (!input) return '';
    return input.dataset.hora || '';
}

// Abre el dial de 12 horas con AM/PM. Igual que el calendario: Flip desde el
// input, sin fondo oscurecido y anclado sobre el input.
function openTimeDialModal(originEl) {
    const input = document.getElementById('inputHora');
    if (!input) return;
    const store = useModalStore();
    const origin = originEl || input;
    store.open(TimeDialModal, {
        noAutoFocus: true,
        noBackdrop: true,
        absolute: true,
        position: { x: 'center', y: 'center' },
        offset: 0,
        value: readHora24(),
        onSelect: (hhmm) => setHoraValue(hhmm),
    }, 'hora', origin);
}

document.addEventListener('click', (ev) => {
    const horaInput = ev.target && ev.target.closest ? ev.target.closest('#inputHora') : null;
    if (horaInput) {
        ev.preventDefault();
        ev.stopPropagation();
        openTimeDialModal(horaInput);
    }
}, true);

// Abre el calendario con morph desde el input. El motor GSAP hace el Flip
// (la ventana nace del input) y el componente anima su contenido desde el centro.
// absolute + position center/center anclan la ventana SOBRE el input en vez de
// centrarla en el viewport.
function openCalendarModal(originEl) {
    const input = document.getElementById('inputFecha');
    if (!input) return;
    const store = useModalStore();
    const origin = originEl || input;
    store.open(CalendarModal, {
        noAutoFocus: true,
        // Sin fondo oscurecido: el calendario se lee como un popover sobre el
        // formulario, no como una modal a pantalla completa. El backdrop sigue
        // existiendo (transparente) así que el clic afuera lo cierra igual.
        noBackdrop: true,
        absolute: true,
        position: { x: 'center', y: 'center' },
        offset: 0,
        // El calendario trabaja con ISO: se le pasa el dataset, no el texto.
        value: readFechaIso(),
        onSelect: (iso) => setFechaValue(iso),
    }, 'calendario', origin);
}

// Un solo listener delegado: el input vive dentro del modal del formulario,
// que el motor recrea en cada apertura, así que no se puede escuchar al montar.
//
// Va en fase CAPTURA a propósito: ModalHost pone @click.stop en .modal-window,
// así que cualquier listener en bubble de document nunca ve los clicks que
// unco dentro del formulario. En captura corre antes de esos handlers.
document.addEventListener('click', (ev) => {
    const input = ev.target && ev.target.closest ? ev.target.closest('#inputFecha') : null;
    if (!input) return;
    ev.preventDefault();
    ev.stopPropagation();
    openCalendarModal(input);
}, true);

function initRichEditor() {
    const editorEl = document.getElementById('richEditor');
    const textarea = document.getElementById('inputContenido');

    if (!editorEl || !textarea) return;

    // Reusar solo si es el editor vivo de ESTA apertura: si quedó una
    // instancia de otra modal (reapertura rápida) o huérfana, se descarta.
    if (richEditor) {
        let usable = false;
        try {
            usable = !!(richEditor.view && richEditor.view.dom && richEditor.view.dom.isConnected)
                && richEditor.__formGen === formGeneration;
        } catch (e) {
            usable = false;
        }
        if (usable) return;
        try { if (typeof richEditor.destroy === 'function') richEditor.destroy(); } catch (e) {}
        richEditor = null;
    }

    try {
        richEditor = new Editor({
            element: editorEl,
            extensions: [
                StarterKit,
                Underline,
                Link.configure({ openOnClick: false }),
                Highlight.configure({ multicolor: true }),
                TextAlign.configure({
                    types: ['heading', 'paragraph'],
                    alignments: ['left', 'center', 'right', 'justify'],
                }),
                TaskList,
                TaskItem,
            ],
            content: textarea.value || '',
            editorProps: { attributes: { class: 'tiptap-editor' } },
            onUpdate: ({ editor }) => {
                textarea.value = editor.getHTML();
            },
        });
        richEditor.__formGen = formGeneration;
    } catch (e) {
        richEditor = null;
    }

    if (!richEditor) {
        editorEl.style.display = 'none';
        textarea.style.display = '';
        return;
    }

    richZoom = 100;
    applyRichZoom();
    refreshRichToolbarState();
}

let richZoom = 100;

function applyRichZoom() {
    if (richZoom < 40) richZoom = 40;
    if (richZoom > 200) richZoom = 200;
    const box = document.getElementById('richEditor');
    if (box) box.style.zoom = String(richZoom / 100);
    const label = document.getElementById('zoomLabel');
    if (label) label.textContent = richZoom + '%';
}

function setRichZoom(v) {
    richZoom = v;
    applyRichZoom();
}

// Tras crear una lista por menú, deja el cursor dentro para que el trigger
// refleje el estado real (el toggle por defecto lo deja afuera).
function placeCursorInList(typeName) {
    try {
        if (!richEditor) return;
        let target = -1;
        richEditor.state.doc.descendants((node, pos) => {
            if (target >= 0) return false;
            if (node.type.name === typeName) { target = pos; return false; }
        });
        if (target < 0) return;
        richEditor.commands.focus(target + 2);
    } catch (e) {}
}

const HL_COLORS = ['#bbf7d0', '#fecdd3', '#ddd6fe', '#fef08a'];

function toggleHighlightColor(color) {
    if (!richEditor) return;
    try {
        if (!color) {
            richEditor.chain().focus().unsetHighlight().run();
        } else {
            richEditor.chain().focus().toggleHighlight({ color }).run();
        }
    } catch (e) {
        // noop
    }
    refreshRichToolbarState();
}

function closeTipPops(except) {
    document.querySelectorAll('.tip-pop.open').forEach((p) => {
        if (except && (p === except || (p.id && p.id === except))) return;
        p.classList.remove('open');
    });
}

function toggleTipPop(id) {
    const pop = document.getElementById(id);
    if (!pop) return;
    const willOpen = !pop.classList.contains('open');
    closeTipPops(pop);
    pop.classList.toggle('open', willOpen);
}

// Prefill del input de enlace con el href actual (si el cursor está en un link).
function syncLinkInput() {
    const input = document.getElementById('linkInput');
    if (!input || document.activeElement === input) return;
    let href = 'https://';
    try {
        if (richEditor && richEditor.isActive('link')) {
            href = richEditor.getAttributes('link').href || href;
        }
    } catch (e) {}
    input.value = href;
}

function applyRichLink() {
    if (!richEditor) return;
    const input = document.getElementById('linkInput');
    const url = input ? String(input.value || '').trim() : '';
    try {
        if (url) richEditor.chain().focus().setLink({ href: url }).run();
        else richEditor.chain().focus().unsetLink().run();
    } catch (e) {
        // noop
    }
    refreshRichToolbarState();
    closeTipPops();
}

function removeRichLink() {
    if (!richEditor) return;
    try {
        richEditor.chain().focus().unsetLink().run();
    } catch (e) {
        // noop
    }
    refreshRichToolbarState();
    closeTipPops();
}

if (typeof window !== 'undefined' && !window.__tipOutsideBound) {
    window.__tipOutsideBound = true;
    document.addEventListener('pointerdown', (e) => {
        const t = e.target && e.target.closest ? e.target.closest('.tip-wrap') : null;
        if (!t) closeTipPops();
    }, true);
}

// Comandos de la toolbar del editor (data-cmd en #richToolbar).
function runRichCommand(cmd) {
    if (!richEditor) return;
    if (cmd === 'zoom-in' || cmd === 'zoom-out') {
        setRichZoom(richZoom + (cmd === 'zoom-in' ? 25 : -25));
        return;
    }
    if (cmd === 'style-menu') { toggleTipPop('stylePop'); return; }
    if (cmd === 'zoom-menu') { toggleTipPop('zoomPop'); return; }
    if (cmd === 'link-menu') { toggleTipPop('linkPop'); syncLinkInput(); return; }
    if (cmd === 'zoom-fit') { setRichZoom(100); closeTipPops(); return; }
    try {
        const chain = richEditor.chain().focus();
        switch (cmd) {
            case 'undo': chain.undo().run(); break;
            case 'redo': chain.redo().run(); break;
            case 'bold': chain.toggleBold().run(); break;
            case 'italic': chain.toggleItalic().run(); break;
            case 'strike': chain.toggleStrike().run(); break;
            case 'underline': chain.toggleUnderline().run(); break;
            case 'highlight': chain.toggleHighlight().run(); break;
            case 'paragraph': chain.setParagraph().run(); break;
            case 'h1': chain.toggleHeading({ level: 1 }).run(); break;
            case 'h2': chain.toggleHeading({ level: 2 }).run(); break;
            case 'h3': chain.toggleHeading({ level: 3 }).run(); break;
            case 'h4': chain.toggleHeading({ level: 4 }).run(); break;
            case 'bullet': chain.toggleBulletList().run(); placeCursorInList('bulletList'); break;
            case 'ordered': chain.toggleOrderedList().run(); placeCursorInList('orderedList'); break;
            case 'task': chain.toggleTaskList().run(); placeCursorInList('taskList'); break;
            case 'list-none':
                if (richEditor.isActive('bulletList')) chain.toggleBulletList().run();
                else if (richEditor.isActive('orderedList')) chain.toggleOrderedList().run();
                break;
            case 'align-left': chain.setTextAlign('left').run(); break;
            case 'align-center': chain.setTextAlign('center').run(); break;
            case 'align-right': chain.setTextAlign('right').run(); break;
            case 'align-justify': chain.setTextAlign('justify').run(); break;
            case 'link': {
                toggleTipPop('linkPop');
                syncLinkInput();
                break;
            }
            case 'clean': chain.unsetAllMarks().clearNodes().run(); break;
            default: return;
        }
    } catch (e) {
        // noop
    }
    refreshRichToolbarState();
}

function refreshRichToolbarState() {
    const toolbar = document.getElementById('richToolbar');
    if (!toolbar) return;
    const marks = { bold: 'bold', italic: 'italic', strike: 'strike', underline: 'underline', link: 'link' };
    const aligns = { 'align-left': 'left', 'align-center': 'center', 'align-right': 'right', 'align-justify': 'justify' };
    toolbar.querySelectorAll('[data-cmd]').forEach((btn) => {
        const cmd = btn.getAttribute('data-cmd');
        let active = false;
        try {
            if (marks[cmd]) active = !!richEditor && richEditor.isActive(marks[cmd]);
            else if (aligns[cmd]) active = !!richEditor && richEditor.isActive({ textAlign: aligns[cmd] });
            else if (cmd === 'highlight-menu') {
                active = !!richEditor && HL_COLORS.some((c) => { try { return richEditor.isActive('highlight', { color: c }); } catch (e) { return false; } });
            }
            else if (cmd === 'link-menu') {
                try { active = !!richEditor && richEditor.isActive('link'); } catch (e) { active = false; }
            }
        } catch (e) {
            active = false;
        }
        btn.classList.toggle('active', active);
        if (cmd === 'undo' || cmd === 'redo') {
            let can = false;
            try {
                can = !!richEditor && !!richEditor.can().chain().focus()[cmd]().run();
            } catch (e) {
                can = false;
            }
            // Sin foco en el editor no hay nada que deshacer visualmente.
            try {
                if (can && richEditor && !richEditor.isFocused) can = false;
            } catch (e) {}
            btn.disabled = !can;
        }
    });
    // Trigger del menú de listas: muestra el icono del estado actual.
    try {
        let kind = 'bullet';
        if (richEditor) {
            if (richEditor.isActive('taskList')) kind = 'task';
            else if (richEditor.isActive('orderedList')) kind = 'ordered';
            else if (richEditor.isActive('bulletList')) kind = 'bullet';
        }
        toolbar.querySelectorAll('[data-listicon]').forEach((s) => {
            s.style.display = s.getAttribute('data-listicon') === kind ? '' : 'none';
        });
        toolbar.querySelectorAll('#listsPop [data-cmd]').forEach((b) => {
            const c = b.getAttribute('data-cmd');
            const on = (c === 'bullet' && kind === 'bullet') || (c === 'ordered' && kind === 'ordered') || (c === 'task' && kind === 'task');
            b.classList.toggle('active', !!on);
        });
    } catch (e) {}
    // Puntos de color: anillo en el activo.
    try {
        toolbar.querySelectorAll('#hlPop [data-hl]').forEach((d) => {
            const c = d.getAttribute('data-hl');
            let on = false;
            try {
                on = !!richEditor && (c ? richEditor.isActive('highlight', { color: c }) : (richEditor.isActive('highlight') && !HL_COLORS.some((k) => richEditor.isActive('highlight', { color: k }))));
            } catch (e) {}
            d.classList.toggle('active', !!on);
        });
    } catch (e) {}
    const styleLabel = document.getElementById('styleLabel');
    let styleKind = 'paragraph';
    try {
        if (richEditor) {
            if (richEditor.isActive('heading', { level: 1 })) styleKind = 'h1';
            else if (richEditor.isActive('heading', { level: 2 })) styleKind = 'h2';
            else if (richEditor.isActive('heading', { level: 3 })) styleKind = 'h3';
            else if (richEditor.isActive('heading', { level: 4 })) styleKind = 'h4';
        }
    } catch (e) {}
    if (styleLabel) styleLabel.textContent = styleKind === 'paragraph' ? 'P' : styleKind.toUpperCase();
    try {
        toolbar.querySelectorAll('#stylePop [data-cmd]').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-cmd') === styleKind);
        });
    } catch (e) {}
    const zoomInput = document.getElementById('zoomInput');
    if (zoomInput && document.activeElement !== zoomInput) zoomInput.value = richZoom + '%';
    try {
        toolbar.querySelectorAll('#zoomPop [data-zoom]').forEach((b) => {
            b.classList.toggle('active', Number(b.getAttribute('data-zoom')) === richZoom);
        });
    } catch (e) {}
}

function bindRichToolbar() {
    const toolbar = document.getElementById('richToolbar');
    if (!toolbar || toolbar.hasAttribute('data-rich-setup')) return;
    toolbar.setAttribute('data-rich-setup', 'true');
    toolbar.addEventListener('mousedown', (e) => {
        // Retener el foco/selección del editor al pulsar la toolbar (los <select>
        // necesitan el foco nativo para desplegarse y no se tocan).
        const btn = e.target && e.target.closest ? e.target.closest('.tip-wrap button') : null;
        if (!btn || btn.disabled) return;
        e.preventDefault();
    });
    toolbar.addEventListener('click', (e) => {
        const la = e.target && e.target.closest ? e.target.closest('[data-link-apply]') : null;
        if (la && toolbar.contains(la)) {
            e.preventDefault();
            applyRichLink();
            return;
        }
        const lr = e.target && e.target.closest ? e.target.closest('[data-link-remove]') : null;
        if (lr && toolbar.contains(lr)) {
            e.preventDefault();
            removeRichLink();
            return;
        }
        const zp = e.target && e.target.closest ? e.target.closest('[data-zoom]') : null;
        if (zp && toolbar.contains(zp)) {
            e.preventDefault();
            setRichZoom(Number(zp.getAttribute('data-zoom')) || 100);
            closeTipPops();
            return;
        }
        const dot = e.target && e.target.closest ? e.target.closest('[data-hl]') : null;
        if (dot && toolbar.contains(dot)) {
            e.preventDefault();
            toggleHighlightColor(dot.getAttribute('data-hl') || '');
            closeTipPops();
            return;
        }
        const btn = e.target && e.target.closest ? e.target.closest('[data-cmd]') : null;
        if (!btn || btn.disabled) return;
        e.preventDefault();
        const cmd = btn.getAttribute('data-cmd');
        if (cmd === 'lists-menu') { toggleTipPop('listsPop'); return; }
        if (cmd === 'highlight-menu') { toggleTipPop('hlPop'); return; }
        if (cmd === 'style-menu') { toggleTipPop('stylePop'); return; }
        if (cmd === 'zoom-menu') { toggleTipPop('zoomPop'); return; }
        if (cmd === 'link-menu') { toggleTipPop('linkPop'); syncLinkInput(); return; }
        runRichCommand(cmd);
        closeTipPops();
    });
    // Escape cierra los popups sin cerrar la modal (captura antes que el host).
    // Enter en el input de zoom lo aplica.
    toolbar.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && toolbar.querySelector('.tip-pop.open')) {
            e.preventDefault();
            e.stopPropagation();
            closeTipPops();
            return;
        }
        if (e.key === 'Enter' && e.target && e.target.id === 'zoomInput') {
            const v = parseInt(e.target.value, 10);
            if (Number.isFinite(v)) setRichZoom(v);
            else applyRichZoom();
            e.target.blur();
            e.preventDefault();
        }
        if (e.key === 'Enter' && e.target && e.target.id === 'linkInput') {
            applyRichLink();
            e.target.blur();
            e.preventDefault();
        }
    }, true);
    toolbar.addEventListener('change', (e) => {
        const sel = e.target && e.target.closest ? e.target.closest('select[data-select]') : null;
        if (!sel) return;
        const v = sel.value;
        runRichCommand(v);
        // Fijar lo elegido: el refresh async puede leer una selección
        // transitoria justo después del comando; el próximo movimiento
        // real del cursor lo corrige solo si hiciera falta.
        try { sel.value = v; } catch (_) {}
    });
    try {
        if (richEditor) {
            richEditor.on('selectionUpdate', refreshRichToolbarState);
            richEditor.on('update', refreshRichToolbarState);
        }
    } catch (e) {
        // noop
    }
    refreshRichToolbarState();
}

function setRichEditorHtml(html) {
    const textarea = document.getElementById('inputContenido');
    const safeHtml = html == null ? '' : String(html);
    if (textarea) textarea.value = safeHtml;

    if (!richEditor) return;
    try {
        if (safeHtml) {
            richEditor.commands.setContent(safeHtml);
        } else {
            richEditor.commands.clearContent();
        }
    } catch (e) {
        // noop
    }
}

function syncRichEditorToTextarea() {
    if (!richEditor) return;
    const textarea = document.getElementById('inputContenido');
    if (!textarea) return;
    try {
        textarea.value = String(richEditor.getHTML() || '');
    } catch (e) {
        // noop
    }
}

function isRichEditorEmpty() {
    if (richEditor) {
        try {
            const text = String(richEditor.getText() || '').replace(/\s+/g, ' ').trim();
            return text.length === 0;
        } catch (e) {
            // cae al textarea
        }
    }
    const textarea = document.getElementById('inputContenido');
    return !textarea || !String(textarea.value || '').trim();
}

function ensureSileoReady() {
    if (window.__sileo_loading) return;
    if (window.sileo && typeof window.sileo.init === 'function') {
        initSileoOnce();
        return;
    }

    window.__sileo_loading = true;

    try {
        const cssHref = 'https://cdn.jsdelivr.net/gh/hamada147/sileo-vanilla/dist/styles.css';
        const hasCss = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).some((l) => {
            const href = String(l.getAttribute('href') || '');
            return href.includes('sileo-vanilla') && href.endsWith('styles.css');
        });
        if (!hasCss) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = cssHref;
            document.head.appendChild(link);
        }
    } catch (e) {
        // noop
    }

    const src = 'https://cdn.jsdelivr.net/gh/hamada147/sileo-vanilla/dist/sileo.iife.js';
    const hasScript = Array.from(document.scripts || []).some((s) => {
        const sSrc = String(s.src || '');
        return sSrc.includes('sileo-vanilla') && sSrc.endsWith('sileo.iife.js');
    });

    if (hasScript) {
        const wait = setInterval(() => {
            if (window.sileo && typeof window.sileo.init === 'function') {
                clearInterval(wait);
                initSileoOnce();
            }
        }, 50);
        setTimeout(() => clearInterval(wait), 5000);
        return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
        initSileoOnce();
    };
    script.onerror = () => {
        window.__sileo_loading = false;
    };
    document.head.appendChild(script);
}

// Las notificaciones SILEO son EXCLUSIVAS de la ruta /panel. /panel es una
// ruta del SPA, no una página aparte: al navegar no hay recarga, así que el
// `body` (y los toasts de SILEO) sobreviven al cambio de ruta. Con este guard
// ningun toast puede dispararse ya en Home/Noticias/Eventos.
function isPanelRoute() {
    if (typeof window === 'undefined') return false;
    return /\/panel(\/|$)/.test(window.location.pathname || '');
}

function initSileoOnce() {
    if (!window.sileo || typeof window.sileo.init !== 'function') return;
    if (!window.__sileo_inited) {
        window.sileo.init({ position: 'top-center' });
        window.__sileo_inited = true;
    }

    if (!window.fireToast) {
        window.fireToast = function (type, title, description) {
            if (!isPanelRoute()) return;
            const start = Date.now();
            const attempt = () => {
                // Re-chequeo: el retry espera hasta 2.5s y durante esa espera
                // el usuario puede haber salido del panel.
                if (!isPanelRoute()) return;
                const has = typeof window.notifySuccess === 'function' && typeof window.notifyInfo === 'function' && typeof window.notifyError === 'function' && typeof window.notifyWarning === 'function';
                if (has) {
                    if (type === 'success') window.notifySuccess(title, description);
                    else if (type === 'info') window.notifyInfo(title, description);
                    else if (type === 'warning') window.notifyWarning(title, description);
                    else window.notifyError(title, description);
                    return;
                }

                if (Date.now() - start > 2500) return;
                setTimeout(attempt, 120);
            };
            attempt();
        };
    }

    if (!window.notifySuccess) {
        window.notifySuccess = function (title, description) {
            if (!isPanelRoute()) return;
            try {
                window.sileo.success({
                    title: title || 'Listo',
                    description: description || '',
                    position: 'top-center'
                });
            } catch (e) {
                // noop
            }
        };
    }

    if (!window.notifyInfo) {
        window.notifyInfo = function (title, description) {
            if (!isPanelRoute()) return;
            try {
                window.sileo.info({
                    title: title || 'Info',
                    description: description || '',
                    position: 'top-center'
                });
            } catch (e) {
                // noop
            }
        };
    }

    if (!window.notifyError) {
        window.notifyError = function (title, description) {
            if (!isPanelRoute()) return;
            try {
                window.sileo.error({
                    title: title || 'Error',
                    description: description || '',
                    position: 'top-center'
                });
            } catch (e) {
                // noop
            }
        };
    }

    if (!window.notifyWarning) {
        window.notifyWarning = function (title, description) {
            if (!isPanelRoute()) return;
            try {
                if (window.sileo && typeof window.sileo.warning === 'function') {
                    window.sileo.warning({
                        title: title || 'Atención',
                        description: description || '',
                        position: 'top-center'
                    });
                } else {
                    window.sileo.info({
                        title: title || 'Atención',
                        description: description || '',
                        position: 'top-center'
                    });
                }
            } catch (e) {
                // noop
            }
        };
    }

}

// Guardar cuenta: registro global incondicional (antes vivía dentro de
// initSileoOnce y solo existía si cargaba sileo).
window.saveAccountChanges = async function () {
    ensureSileoReady();
    const token = sessionStorage.getItem('session_token');
    if (!token) {
        if (window.fireToast) {
            window.fireToast('error', 'Sesión', 'No hay sesión activa');
        }
        return;
    }

    const nombreInput = document.getElementById('nombreUsuario');
    const nombre = (nombreInput ? nombreInput.value : '').trim();
    if (!nombre) {
        if (window.fireToast) {
            window.fireToast('info', 'Revisá el nombre', 'Nombre inválido');
        }
        return;
    }

    const spinner = document.getElementById('saveSpinner');
    const saveBtn = document.querySelector('.btn-save');

    try {
        if (spinner) spinner.style.display = 'inline-block';
        if (saveBtn) saveBtn.disabled = true;

        const response = await fetch(`${API_BASE}/usuarios/update_nombre.php`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ nombre })
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.success) {
            if (response.status === 409) {
                if (window.fireToast) {
                    window.fireToast('warning', 'Nombre de usuario', 'Ese nombre ya está en uso. Elegí otro.');
                }
                return;
            }
            throw new Error(result.error || 'Error al guardar cambios');
        }

        if (result.usuario) {
            sessionStorage.setItem('user_info', JSON.stringify(result.usuario));

            const emailEl = document.getElementById('userEmail');
            if (emailEl) emailEl.textContent = (result.usuario.email) ? String(result.usuario.email) : '';
        }

        if (window.fireToast) {
            window.fireToast('success', 'Nombre de usuario', 'Tu nombre de usuario se actualizó correctamente.');
        }

        DraftStorage.clear('account_nombre');

        modalManager.closeAll();
    } catch (error) {
        console.error('Error al guardar cuenta:', error);
        if (window.fireToast) {
            window.fireToast('error', 'Error', error.message || 'Error al guardar cambios');
        }
    } finally {
        if (spinner) spinner.style.display = 'none';
        if (saveBtn) saveBtn.disabled = false;
    }
};

// Controles del form: se bindean al montar FormModal (el DOM no existe en init).
function bindFormControls() {
    // Form buttons
    const cancelBtn = document.getElementById('cancelBtn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', closeForm);
    }
    const saveBtn = document.getElementById('saveBtn');
    if (saveBtn) {
        saveBtn.addEventListener('click', handleSave);
    }

    // File uploads
    const inputImagen = document.getElementById('inputImagen');
    if (inputImagen) {
        inputImagen.addEventListener('change', (e) => handleFileUpload(e, 'imagen'));
    }
    const inputVideo = document.getElementById('inputVideo');
    if (inputVideo) {
        inputVideo.addEventListener('change', (e) => handleFileUpload(e, 'video'));
    }

    // Días de visibilidad
    const inputDias = document.getElementById('inputDias');
    const checkDiasVisibilidad = document.getElementById('checkDiasVisibilidad');
    const hintDias = document.getElementById('hintDias');

    function updateDiasVisibilidadUI() {
        if (!inputDias || !checkDiasVisibilidad || !hintDias) return;

        const enabled = !!checkDiasVisibilidad.checked;
        inputDias.disabled = !enabled;

        if (!enabled) {
            hintDias.textContent = 'Siempre visible';
            return;
        }

        const dias = Number.parseInt(inputDias.value || '30', 10);
        const diasSafe = Number.isFinite(dias) && dias > 0 ? dias : 30;
        hintDias.textContent = `Se eliminará automáticamente después de ${diasSafe} días`;
    }

    if (checkDiasVisibilidad) {
        checkDiasVisibilidad.addEventListener('change', function () {
            syncFormDataFromInputs();
            updateDiasVisibilidadUI();
        });
    }

    if (inputDias) {
        inputDias.addEventListener('input', function () {
            syncFormDataFromInputs();
            updateDiasVisibilidadUI();
        });
    }

    setupNumberSteppers();

    updateDiasVisibilidadUI();
}

// Setup event listeners
function setupEventListeners() {
    // Tabs
    document.querySelectorAll('.sidebar-nav-item[data-tab="noticias"], .sidebar-nav-item[data-tab="eventos"], .sidebar-nav-item[data-tab="usuarios"], .sidebar-nav-item[data-tab="eventos-inscriptos"], .mobile-top-item[data-tab], .mobile-bottom-item[data-tab]').forEach(btn => {
        btn.addEventListener('click', function () {
            const tab = this.dataset.tab;
            switchTab(tab);
        });
    });

    // Add button
    const addBtn = document.getElementById('addBtn');
    if (addBtn) {
        addBtn.addEventListener('click', openNewForm);
    }




    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function (e) {
            e.preventDefault();
            logoutAndRedirect();
        });
    }

    const logoutBtnMobile = document.getElementById('logoutBtnMobile');
    if (logoutBtnMobile) {
        logoutBtnMobile.addEventListener('click', function (e) {
            e.preventDefault();
            logoutAndRedirect();
        });
    }
}

function logoutAndRedirect() {
    sessionStorage.removeItem('session_token');
    sessionStorage.removeItem('user_info');
    sessionStorage.removeItem('token_expires');
    window.location.replace(HOME_URL);
}

// Switch tab
function switchTab(tab) {
    if (tab !== 'noticias' && tab !== 'eventos' && tab !== 'usuarios' && tab !== 'eventos-inscriptos') return;
    if (tab === 'usuarios' && !isDirectorUser()) return;
    activeTab = tab;

    // AGREGAR DELAY PARA QUE EL RIPPLE COMPLETE
    setTimeout(() => {
        // Update sidebar
        document.querySelectorAll('.sidebar-nav-item[data-tab="noticias"], .sidebar-nav-item[data-tab="eventos"], .sidebar-nav-item[data-tab="usuarios"], .sidebar-nav-item[data-tab="eventos-inscriptos"]').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.tab === tab) {
                btn.classList.add('active');
            }
        });

        // Update mobile top nav
        document.querySelectorAll('.mobile-top-item[data-tab]').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.tab === tab) {
                btn.classList.add('active');
            }
        });

        // Update mobile bottom nav
        document.querySelectorAll('.mobile-bottom-item[data-tab]').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.tab === tab) {
                btn.classList.add('active');
            }
        });

    }, 50); // 50ms de delay
    const contentTitle = document.getElementById('contentTitle');
    const contentSubtitle = document.getElementById('contentSubtitle');
    const addBtnText = document.getElementById('addBtnText');
    const addBtn = document.getElementById('addBtn');

    if (tab === 'noticias') {
        if (contentTitle) contentTitle.textContent = 'Gestión de Noticias';
        if (contentSubtitle) contentSubtitle.textContent = 'Panel de Administración';
        if (addBtnText) addBtnText.textContent = 'Agregar Noticia';
        if (addBtn) addBtn.style.display = '';
    } else {
        if (tab === 'eventos') {
            if (contentTitle) contentTitle.textContent = 'Gestión de Eventos';
            if (contentSubtitle) contentSubtitle.textContent = 'Panel de Administración';
            if (addBtnText) addBtnText.textContent = 'Agregar Evento';
            if (addBtn) addBtn.style.display = '';
        } else if (tab === 'eventos-inscriptos') {
            if (contentTitle) contentTitle.textContent = 'Eventos a los que estás inscripto';
            if (contentSubtitle) contentSubtitle.textContent = 'Panel de Administración';
            if (addBtn) addBtn.style.display = 'none';
        } else {
            if (contentTitle) contentTitle.textContent = 'Gestión de Usuarios';
            if (contentSubtitle) contentSubtitle.textContent = 'Solo Director';
            if (addBtn) addBtn.style.display = 'none';
        }
    }

    closeFormImmediate();

    if (tab === 'eventos-inscriptos') {
        hideUsersSection();
        showEventosInscriptosSection();
        renderEventosInscriptos();
        return;
    }

    if (tab === 'usuarios') {
        hideEventosInscriptosSection();
        showUsersSection();
        loadUsuarios();
        return;
    }

    hideEventosInscriptosSection();
    hideUsersSection();
    renderItems();
}

function showEventosInscriptosSection() {
    const eventosSection = document.getElementById('eventosInscriptosSection');
    const itemsList = document.getElementById('itemsList');
    const usersSection = document.getElementById('usersSection');
    const formContainer = document.getElementById('formContainer');

    if (eventosSection) eventosSection.style.display = '';
    if (itemsList) itemsList.style.display = 'none';
    if (usersSection) usersSection.style.display = 'none';
    if (formContainer) formContainer.classList.remove('active');
}

function hideEventosInscriptosSection() {
    const eventosSection = document.getElementById('eventosInscriptosSection');
    if (eventosSection) eventosSection.style.display = 'none';
}

function setupEventosInscriptosAccordion() {
    const list = document.getElementById('eventosInscriptosList');
    if (!list || list.hasAttribute('data-accordion-setup')) return;
    list.setAttribute('data-accordion-setup', 'true');

    list.querySelectorAll('[data-accordion-toggle]').forEach((header) => {
        header.addEventListener('click', function () {
            const key = this.getAttribute('data-accordion-toggle');
            if (!key) return;
            const section = list.querySelector(`[data-accordion-section="${key}"]`);
            if (!section) return;
            section.classList.toggle('open');
        });
    });
}

function renderEventosInscriptos() {
    setupEventosInscriptosAccordion();
    const target = document.getElementById('eventosInscriptosItems');
    if (!target) return;

    // TODO: conectar a la data real de inscripciones del usuario.
    // Por ahora: placeholder para no romper la UI.
    target.innerHTML = `
        <div class="users-row">
            <div class="users-row-info">
                <h3 class="users-row-title">No hay eventos inscriptos</h3>
            </div>
        </div>
    `;
}

function isDirectorUser() {
    try {
        const raw = sessionStorage.getItem('user_info');
        if (!raw) return false;
        const u = JSON.parse(raw);
        const name = (u && u.usuario ? String(u.usuario) : '').toLowerCase();
        const rol = (u && u.rol ? String(u.rol) : '').toLowerCase();
        return name === 'director' || rol === 'director';
    } catch (e) {
        return false;
    }
}

function updateMobileNavGrid() {
    const mobileBottomNav = document.querySelector('.mobile-bottom-nav');
    if (!mobileBottomNav) return;

    const isDirector = isDirectorUser();

    if (isDirector) {
        mobileBottomNav.classList.add('three-columns');
        mobileBottomNav.classList.remove('two-columns');
    } else {
        mobileBottomNav.classList.add('two-columns');
        mobileBottomNav.classList.remove('three-columns');
    }
}

function setupUsersUi() {
    const canSeeUsers = isDirectorUser();
    document.querySelectorAll('[data-tab="usuarios"]').forEach((el) => {
        el.style.display = canSeeUsers ? '' : 'none';
    });

    const usersList = document.getElementById('usersList');
    if (usersList && !usersList.hasAttribute('data-users-accordion-setup')) {
        usersList.setAttribute('data-users-accordion-setup', 'true');

        usersList.querySelectorAll('[data-accordion-toggle]').forEach((header) => {
            header.addEventListener('click', function (e) {
                const target = e.target;
                if (target && target.closest && target.closest('.users-accordion-action')) return;

                const key = this.getAttribute('data-accordion-toggle');
                if (!key) return;
                const section = usersList.querySelector(`[data-accordion-section="${key}"]`);
                if (!section) return;
                section.classList.toggle('open');
            });
        });

        usersList.addEventListener('click', function (e) {
            const btn = e.target && e.target.closest ? e.target.closest('.users-delete-btn') : null;
            if (!btn) return;
            const id = btn.getAttribute('data-user-id');
            if (!id) return;
            openDeleteUserModal(Number(id), btn);
        });

        const vaciarBtn = document.getElementById('usersVaciarAlumnosBtn');
        if (vaciarBtn) {
            vaciarBtn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                openVaciarAlumnosModal(vaciarBtn);
            });
        }
    }

    const usersCreateForm = document.getElementById('usersCreateForm');
    if (usersCreateForm && !usersCreateForm.hasAttribute('data-submit-setup')) {
        usersCreateForm.setAttribute('data-submit-setup', 'true');
        usersCreateForm.addEventListener('submit', function (e) {
            e.preventDefault();
        });
    }

    const createBtn = document.getElementById('userCreateBtn');
    if (createBtn) {
        createBtn.addEventListener('click', handleCreateUser);
    }

    const cancelBtn = document.getElementById('userCancelBtn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', clearCreateUserForm);
    }

    restoreUserFormDraft();
    setupUserFormDraftAutosave();

    if (canSeeUsers && activeTab === 'usuarios') {
        showUsersSection();
        loadUsuarios();
    } else {
        hideUsersSection();
    }
}

function showUsersSection() {
    const usersSection = document.getElementById('usersSection');
    const itemsList = document.getElementById('itemsList');
    const formContainer = document.getElementById('formContainer');
    if (usersSection) usersSection.style.display = '';
    if (itemsList) itemsList.style.display = 'none';
    if (formContainer) formContainer.classList.remove('active');
}

function hideUsersSection() {
    const usersSection = document.getElementById('usersSection');
    const itemsList = document.getElementById('itemsList');
    if (usersSection) usersSection.style.display = 'none';
    if (itemsList) itemsList.style.display = '';
}

function showUsersMessage(text, isError) {
    const el = document.getElementById('usersMessage');
    if (!el) return;
    el.textContent = text;
    el.style.display = text ? 'block' : 'none';
    el.style.color = isError ? '#b91c1c' : '';
}

function clearCreateUserForm() {
    const u = document.getElementById('userNuevoUsuario');
    const e = document.getElementById('userNuevoEmail');
    const p = document.getElementById('userNuevoPassword');
    const r = document.getElementById('userNuevoRol');
    const c = document.getElementById('userNuevoCiclo');
    if (u) u.value = '';
    if (e) e.value = '';
    if (p) p.value = '';
    if (r) r.value = 'alumno';
    if (c) c.value = '';

    // Sync custom dropdown
    syncCustomRolSelect();

    DraftStorage.clear('create_user');
    showUsersMessage('', false);
}

async function loadUsuarios(silent = false) {
    if (!isDirectorUser()) return;

    const token = sessionStorage.getItem('session_token');
    if (!token) {
        window.location.replace(`${HOME_URL}?login=required`);
        return;
    }

    isLoading = true;
    // Los skeletons son solo para la carga inicial. En un refresco posterior a
    // crear/editar/borrar sustituían las cards por placeholders y se veía el
    // parpadeo skeleton -> card.
    if (!silent) renderSkeletons();

    try {
        const url = `${API_BASE}/usuarios/index.php?_ts=${Date.now()}`;
        const resp = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${token}`
            },
            cache: 'no-store'
        });

        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok || !payload.success) {
            throw new Error(payload.error || 'Error al cargar usuarios');
        }

        usuariosData = Array.isArray(payload.data) ? payload.data : [];
        showUsersMessage(`Usuarios cargados: ${usuariosData.length}`, false);
    } catch (e) {
        usuariosData = [];
        showUsersMessage(e.message || 'Error al cargar usuarios', true);
    } finally {
        isLoading = false;
        renderUsuarios();
    }
}

function renderUsuarios() {
    const directoresList = document.getElementById('usersDirectoresList');
    const profesoresList = document.getElementById('usersProfesoresList');
    const alumnosList = document.getElementById('usersAlumnosList');
    if (!profesoresList || !alumnosList) return;

    const normalized = Array.isArray(usuariosData) ? usuariosData.slice() : [];
    normalized.sort((a, b) => String(a?.usuario || '').localeCompare(String(b?.usuario || ''), 'es'));

    const roleOf = (u) => String(u?.rol || '').trim().toLowerCase();

    const directores = normalized.filter((u) => roleOf(u) === 'director');
    const profesores = normalized.filter((u) => roleOf(u) === 'profesor');
    const alumnos = normalized.filter((u) => roleOf(u) === 'alumno');
    const sinRol = normalized.filter((u) => {
        const r = roleOf(u);
        return r !== 'director' && r !== 'profesor' && r !== 'alumno';
    });

    const msgEl = document.getElementById('usersMessage');
    if (msgEl && msgEl.style.display === 'block' && !msgEl.style.color) {
    }

    const rowHtml = (u, idx) => {
        const activo = (u.activo === true || u.activo === 1 || u.activo === '1') ? 'Sí' : 'No';
        const title = `${idx + 1}. ${u.usuario}`;
        return `
            <div class="users-row" data-id="${u.id}">
                <div class="users-row-info">
                    <h3 class="users-row-title">${title}</h3>
                    <p class="users-row-meta">Rol: ${u.rol} • Activo: ${activo} • Ciclo: ${u.ciclo_lectivo}</p>
                </div>
                <div class="users-row-actions">
                    <button type="button" class="users-delete-btn" data-user-id="${u.id}">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 16h10l1-16"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
                        <span>Eliminar</span>
                    </button>
                </div>
            </div>
        `;
    };

    if (directoresList) {
        directoresList.innerHTML = directores.length
            ? directores.map(rowHtml).join('')
            : `
                <div class="users-row">
                    <div class="users-row-info">
                        <h3 class="users-row-title">No hay directores</h3>
                    </div>
                </div>
            `;
    }

    profesoresList.innerHTML = profesores.length
        ? profesores.map(rowHtml).join('')
        : `
            <div class="users-row">
                <div class="users-row-info">
                    <h3 class="users-row-title">No hay profesores</h3>
                </div>
            </div>
        `;

    alumnosList.innerHTML = alumnos.length
        ? alumnos.map(rowHtml).join('')
        : `
            <div class="users-row">
                <div class="users-row-info">
                    <h3 class="users-row-title">No hay alumnos</h3>
                </div>
            </div>
        `;
}

async function handleDeleteUser(userId) {
    if (!isDirectorUser()) return;
    if (!userId || Number.isNaN(userId)) return;

    const token = sessionStorage.getItem('session_token');
    if (!token) {
        window.location.replace(`${HOME_URL}?login=required`);
        return;
    }

    try {
        showUsersMessage('Eliminando usuario...', false);
        const resp = await fetch(`${API_BASE}/usuarios/delete.php`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ id: userId })
        });

        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok || !payload.success) {
            throw new Error(payload.error || 'Error al eliminar usuario');
        }

        usuariosData = usuariosData.filter((u) => Number(u.id) !== Number(userId));
        renderUsuarios();
        showUsersMessage('Usuario eliminado', false);

        if (window.fireToast) {
            window.fireToast('success', 'Usuario eliminado', 'El usuario se eliminó correctamente.');
        }
    } catch (e) {
        showUsersMessage(e.message || 'Error al eliminar usuario', true);

        if (window.fireToast) {
            window.fireToast('error', 'Error', e.message || 'Error al eliminar usuario');
        }
    }
}

async function handleVaciarAlumnos() {
    if (!isDirectorUser()) return;
    openVaciarAlumnosModal(document.getElementById('usersVaciarAlumnosBtn'));
}

async function performVaciarAlumnos() {
    if (!isDirectorUser()) return;

    const token = sessionStorage.getItem('session_token');
    if (!token) {
        window.location.replace(`${HOME_URL}?login=required`);
        return;
    }

    try {
        showUsersMessage('Vaciando alumnos...', false);
        const resp = await fetch(`${API_BASE}/usuarios/delete_alumnos.php`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok || !payload.success) {
            throw new Error(payload.error || 'Error al vaciar alumnos');
        }

        usuariosData = usuariosData.filter((u) => String(u?.rol || '').toLowerCase() !== 'alumno');
        renderUsuarios();
        showUsersMessage('Lista de alumnos vaciada', false);

        if (window.fireToast) {
            window.fireToast('success', 'Lista vaciada', 'Se eliminaron todos los alumnos.');
        }
    } catch (e) {
        showUsersMessage(e.message || 'Error al vaciar alumnos', true);

        if (window.fireToast) {
            window.fireToast('error', 'Error', e.message || 'Error al vaciar alumnos');
        }
    }
}

let deleteUserModalId = null;

function closeDeleteUserModal(done) {
    if (deleteUserModalId != null) {
        try { useModalStore().close(deleteUserModalId); } catch (e) {}
        deleteUserModalId = null;
    }
    deleteUserPendingId = null;
    deleteUserOriginElement = null;
    if (typeof done === 'function') done();
}

function openDeleteUserModal(userId, originEl) {
    deleteUserPendingId = userId;
    deleteUserOriginElement = originEl || null;

    deleteUserModalId = openDeleteConfirm({
        title: 'Eliminar usuario',
        message: '¿Eliminar este usuario permanentemente?',
        absolute: true,
        originEl: originEl || null,
        onConfirm: () => {
            const id = deleteUserPendingId;
            closeDeleteUserModal(() => {
                if (id != null && id !== '') handleDeleteUser(Number(id));
            });
        },
    });
}

let vaciarModalId = null;

function closeVaciarAlumnosModal(done) {
    if (vaciarModalId != null) {
        try { useModalStore().close(vaciarModalId); } catch (e) {}
        vaciarModalId = null;
    }
    vaciarAlumnosOriginElement = null;
    if (typeof done === 'function') done();
}

function openVaciarAlumnosModal(originEl) {
    vaciarAlumnosOriginElement = originEl || null;

    vaciarModalId = openDeleteConfirm({
        title: 'Vaciar lista',
        message: '¿Vaciar la lista de alumnos? Esto eliminará todos los alumnos permanentemente.',
        absolute: true,
        originEl: originEl || null,
        onConfirm: () => {
            closeVaciarAlumnosModal(() => {
                performVaciarAlumnos();
            });
        },
    });
}

window.openDeleteUserModal = openDeleteUserModal;
window.closeDeleteUserModal = closeDeleteUserModal;
window.openVaciarAlumnosModal = openVaciarAlumnosModal;
window.closeVaciarAlumnosModal = closeVaciarAlumnosModal;

async function handleCreateUser() {
    if (!isDirectorUser()) return;

    const token = sessionStorage.getItem('session_token');
    if (!token) {
        window.location.replace(`${HOME_URL}?login=required`);
        return;
    }

    const usuario = (document.getElementById('userNuevoUsuario')?.value || '').trim();
    const email = (document.getElementById('userNuevoEmail')?.value || '').trim();
    const password = (document.getElementById('userNuevoPassword')?.value || '');
    const rol = String(document.getElementById('userNuevoRol')?.value || 'alumno').trim().toLowerCase() || 'alumno';
    const cicloRaw = (document.getElementById('userNuevoCiclo')?.value || '').trim();

    if (!usuario || !email || !password) {
        showUsersMessage('Completá usuario, correo y contraseña', true);
        return;
    }

    const ciclo_lectivo = cicloRaw ? Number(cicloRaw) : undefined;

    try {
        showUsersMessage('Creando usuario...', false);

        const resp = await fetch(`${API_BASE}/usuarios/create.php`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                usuario,
                email,
                password,
                rol,
                ciclo_lectivo
            })
        });

        const payload = await resp.json();
        if (!resp.ok) {
            throw new Error(payload.error || 'Error al crear usuario');
        }

        showUsersMessage('Usuario creado correctamente', false);
        if (window.notifySuccess) {
            window.notifySuccess('Usuario creado', 'El usuario se creó correctamente.');
        }
        DraftStorage.clear('create_user');
        clearCreateUserForm();
        loadUsuarios(true);
    } catch (e) {
        showUsersMessage(e.message || 'Error al crear usuario', true);
    }
}

// Cargar datos desde la API
async function loadData(silent = false) {
    const token = sessionStorage.getItem('session_token');
    if (!token) {
        window.location.replace(`${HOME_URL}?login=required`);
        return;
    }

    isLoading = true;
    // Ver loadUsuarios: el skeleton solo en la carga inicial, para que al
    // guardar o borrar una noticia/evento no parpadee.
    if (!silent) renderSkeletons();

    try {
        // Cargar noticias
        const noticiasResponse = await fetch(`${API_BASE}/noticias/mis.php`, {
            headers: {
                'Authorization': `Bearer ${token}`
            },
            cache: 'no-store'
        });

        // Cargar eventos
        const eventosResponse = await fetch(`${API_BASE}/eventos/mis.php`, {
            headers: {
                'Authorization': `Bearer ${token}`
            },
            cache: 'no-store'
        });

        if (noticiasResponse.ok) {
            noticiasData = await noticiasResponse.json();
        } else if (noticiasResponse.status === 401) {
            logoutAndRedirect();
            return;
        } else {
            console.error('Error cargando noticias:', noticiasResponse.status);
            noticiasData = [];
        }

        if (eventosResponse.ok) {
            eventosData = await eventosResponse.json();
        } else if (eventosResponse.status === 401) {
            logoutAndRedirect();
            return;
        } else {
            console.error('Error cargando eventos:', eventosResponse.status);
            eventosData = [];
        }
    } catch (error) {
        console.error('Error cargando datos:', error);
        noticiasData = [];
        eventosData = [];
    } finally {
        isLoading = false;
        renderItems();
    }
}

// Render items
function renderItems() {
    if (activeTab === 'usuarios') return;
    const itemsList = document.getElementById('itemsList');
    const currentItems = activeTab === 'noticias' ? noticiasData : eventosData;
    const visibleItems = currentItems.filter(item => {
        if (!item) return false;
        if (activeTab === 'noticias') {
            const flag = (item.activa ?? item.activo);
            return flag === true || flag === 1 || flag === '1';
        }
        return item.activo === true || item.activo === 1 || item.activo === '1';
    });

    const parseToMs = (value) => {
        const raw = String(value || '').trim();
        if (!raw) return 0;
        const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) {
            const y = Number(m[1]);
            const mo = Number(m[2]) - 1;
            const d = Number(m[3]);
            return new Date(y, mo, d).getTime();
        }
        const isoLike = raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') : raw;
        const dt = new Date(isoLike);
        return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
    };

    visibleItems.sort((a, b) => {
        const aMs = parseToMs(a.created_at) || parseToMs(a.created_date);
        const bMs = parseToMs(b.created_at) || parseToMs(b.created_date);
        if (bMs !== aMs) return bMs - aMs;
        return Number(b.id || 0) - Number(a.id || 0);
    });

    if (visibleItems.length === 0) {
        itemsList.innerHTML = `
            <div class="empty-state">
                <p class="empty-state-text">No hay ${activeTab} publicados</p>
            </div>
        `;
        return;
    }

    itemsList.innerHTML = visibleItems.map(item => {
        const mediaItems = Array.isArray(item.media_items) ? item.media_items : [];
        const firstImageUrl = mediaItems.find(m => m && m.type === 'image' && m.url);
        const firstVideoUrl = mediaItems.find(m => m && m.type === 'video' && m.url);
        const firstImage = firstImageUrl || mediaItems.find(m => m && m.type === 'image' && m.storage_id);
        const firstVideo = firstVideoUrl || mediaItems.find(m => m && m.type === 'video' && m.storage_id);

        const imageStorageId = firstImage && firstImage.storage_id ? firstImage.storage_id : '';
        const imageDirectUrl = firstImage && firstImage.url ? firstImage.url : (item.imagen_url || '');
        const hasVideo = !!firstVideo || !!item.video_url;

        return `
        <div class="item-card" data-id="${item.id}">
            <div class="item-content">
                ${imageStorageId ?
                `<img data-storage-id="${imageStorageId}" alt="" class="item-thumbnail">` :
                imageDirectUrl ?
                    `<img src="${imageDirectUrl}" alt="" class="item-thumbnail">` :
                    hasVideo ?
                        `<div class="item-video-placeholder">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polygon points="23 7 16 12 23 17 23 7"></polygon>
                            <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
                        </svg>
                    </div>` : ''
            }
                <div class="item-info">
                    <h3 class="item-title">${item.titulo}</h3>
                    <p class="item-meta">
                        ${activeTab === 'eventos' ? `${formatDate(item.fecha_evento)}${item.hora_evento ? ` • ${String(item.hora_evento).slice(0, 5)}` : ''}` : `${formatDate(item.created_date)}`} • 
                        Autor: ${(item && item.autor && item.autor.nombre) ? String(item.autor.nombre) : ''} • 
                        Expira: ${formatDate(item.fecha_expiracion)}
                    </p>
                </div>
            </div>
            <div class="item-actions">
                <button class="item-action-btn edit" onclick="openEditForm(${item.id}, this)">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-pen-icon lucide-pen"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/></svg>
                </button>
                <button class="item-action-btn delete" onclick="openDeleteModal(${item.id}, this)">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                </button>
            </div>
        </div>
        `;
    }).join('');

    hydrateItemThumbnails(itemsList);
}

async function hydrateItemThumbnails(container) {
    if (!container) return;
    const imgs = Array.from(container.querySelectorAll('img[data-storage-id]'));
    for (const img of imgs) {
        const storageId = img.getAttribute('data-storage-id');
        if (!storageId) continue;
        const url = await getObjectUrlForStorageId(storageId);
        if (url) img.src = url;
    }
}

// Format date
function formatDate(dateString) {
    const raw = String(dateString || '').trim();
    if (!raw) return '';

    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    let date;
    if (m) {
        const y = Number(m[1]);
        const mo = Number(m[2]) - 1;
        const d = Number(m[3]);
        date = new Date(y, mo, d);
    } else {
        const isoLike = raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') : raw;
        date = new Date(isoLike);
    }

    if (Number.isNaN(date.getTime())) return '';
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    let formatted = date.toLocaleDateString('es-ES', options);
    formatted = formatted.replace(/(^\w|\s\w)/g, m => m.toUpperCase());
    return formatted;
}

// Open new form
function openNewForm() {
    closeFormImmediate();
    editingItem = null;
    formOriginElement = document.getElementById('addBtn');

    if (activeTab === 'noticias') {
        formData = {
            titulo: '',
            contenido: '',
            tipo_media: 'ninguno',
            media_items: [],
            imagen_url: '',
            video_url: '',
            dias_visibilidad: 30,
            dias_visibilidad_enabled: false,
            activa: true
        };
    } else {
        formData = {
            titulo: '',
            descripcion: '',
            fecha_evento: '',
            hora_evento: '',
            lugar: '',
            tipo_media: 'ninguno',
            media_items: [],
            imagen_url: '',
            video_url: '',
            dias_visibilidad: 30,
            dias_visibilidad_enabled: false,
            activo: true
        };
    }

    showForm(formOriginElement);
}

// Open edit form (el llenado lo hace el mount de FormModal)
function openEditForm(itemId, originEl) {
    const currentItems = activeTab === 'noticias' ? noticiasData : eventosData;
    const itemIdNum = Number(itemId);
    const item = currentItems.find(i => Number(i && i.id) === itemIdNum);

    if (!item) return;

    closeFormImmediate();
    editingItem = item;
    formData = { ...item };

    if (formData.dias_visibilidad_enabled == null) {
        formData.dias_visibilidad_enabled = !!formData.fecha_expiracion;
    }
    if (formData.dias_visibilidad == null) {
        const createdDateRaw = String(formData.created_date || '').trim();
        const expRaw = String(formData.fecha_expiracion || '').trim();
        if (createdDateRaw && expRaw) {
            const created = new Date(`${createdDateRaw}T00:00:00`);
            const exp = new Date(`${expRaw}T00:00:00`);
            const diffMs = exp.getTime() - created.getTime();
            const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
            if (Number.isFinite(diffDays) && diffDays > 0) {
                formData.dias_visibilidad = diffDays;
            }
        }
    }

    if (!Array.isArray(formData.media_items)) {
        formData.media_items = [];
        if (formData.imagen_url) formData.media_items.push({ type: 'image', url: formData.imagen_url });
        if (formData.video_url) formData.media_items.push({ type: 'video', url: formData.video_url });
    }
    formOriginElement = originEl || null;

    showForm(originEl);
}

// Update form UI
function updateFormUI() {
    const formTitle = document.getElementById('formTitle');
    const labelContenido = document.getElementById('labelContenido');
    const inputTitulo = document.getElementById('inputTitulo');
    const inputContenido = document.getElementById('inputContenido');
    const inputDias = document.getElementById('inputDias');
    const checkDiasVisibilidad = document.getElementById('checkDiasVisibilidad');
    const hintDias = document.getElementById('hintDias');

    const eventoFields = document.getElementById('eventoFields');
    const saveBtnText = document.getElementById('saveBtnText');
    const mediaPreview = document.getElementById('mediaPreview');
    const imageUploadBox = document.getElementById('imageUploadBox');
    const videoUploadBox = document.getElementById('videoUploadBox');

    // Title
    if (editingItem) {
        formTitle.textContent = `Editar ${activeTab === 'noticias' ? 'Noticia' : 'Evento'}`;
        saveBtnText.textContent = 'Guardar cambios';
    } else {
        formTitle.textContent = `${activeTab === 'noticias' ? 'Nueva Noticia' : 'Nuevo Evento'}`;
        saveBtnText.textContent = 'Publicar';
    }

    // Fields
    inputTitulo.value = formData.titulo || '';
    inputDias.value = formData.dias_visibilidad || 30;

    if (checkDiasVisibilidad) {
        checkDiasVisibilidad.checked = !!formData.dias_visibilidad_enabled;
    }

    if (inputDias && checkDiasVisibilidad) {
        inputDias.disabled = !checkDiasVisibilidad.checked;
    }

    if (hintDias) {
        if (checkDiasVisibilidad && !checkDiasVisibilidad.checked) {
            hintDias.textContent = 'Siempre visible';
        } else {
            const dias = Number.parseInt(inputDias.value || '30', 10);
            const diasSafe = Number.isFinite(dias) && dias > 0 ? dias : 30;
            hintDias.textContent = `Se eliminará automáticamente después de ${diasSafe} días`;
        }
    }

    if (activeTab === 'noticias') {
        labelContenido.textContent = 'Contenido';
        if (inputContenido) inputContenido.value = formData.contenido || '';
        setRichEditorHtml(formData.contenido || '');
        eventoFields.style.display = 'none';
    } else {
        labelContenido.textContent = 'Descripción';
        if (inputContenido) inputContenido.value = formData.descripcion || '';
        setRichEditorHtml(formData.descripcion || '');
        eventoFields.style.display = 'grid';

        setFechaValue(formData.fecha_evento || '');
        setHoraValue(formData.hora_evento || '');
        document.getElementById('inputLugar').value = formData.lugar || '';
    }

    // Media preview
    imageUploadBox.classList.remove('active');
    videoUploadBox.classList.remove('active');
    // Solo se oculta: NO se hace innerHTML='' porque eso desmontaría los
    // <video> y al mostrar la galería de nuevo reiniciarían desde el frame 0.
    // El render de más abajo reutiliza las tarjetas que siguen existiendo.
    mediaPreview.style.display = 'none';

    const mediaItems = Array.isArray(formData.media_items) ? formData.media_items : [];
    const firstImage = mediaItems.find(m => m && m.type === 'image' && (m.url || m.storage_id));
    const firstVideo = mediaItems.find(m => m && m.type === 'video' && (m.url || m.storage_id));

    imageUploadBox.classList.toggle('active', !!firstImage);
    videoUploadBox.classList.toggle('active', !!firstVideo);

    (async () => {
        const resolved = await Promise.all(mediaItems.map(async (m, index) => {
            if (!m) return null;
            const storageId = m.storage_id ?? m.storageId;
            const resolvedUrl = m.url || (storageId ? await getObjectUrlForStorageId(storageId) : '');
            if (!resolvedUrl) return null;
            return { ...m, __index: index, __resolvedUrl: resolvedUrl };
        }));

        const showItems = resolved.filter(x => x && x.__resolvedUrl);
        if (showItems.length === 0) {
            mediaPreview.style.display = 'none';
            mediaPreview.innerHTML = '';
            mediaCardNodes.clear();
            return;
        }

        mediaPreview.style.display = 'block';

        // Re-sync de dots cuando cambia el tamaño (se reconecta una sola
        // vez: el contenedor persiste entre renders).
        if (!mediaPreview.dataset.dotsBound) {
            mediaPreview.dataset.dotsBound = '1';
            const mediaRO = new ResizeObserver(() => {
                if (typeof mediaPreview._syncDots === 'function') mediaPreview._syncDots();
            });
            mediaRO.observe(mediaPreview);
        }

        // Caja con scroll: las celdas van adentro; los dots quedan AFUERA
        // (hermanos), así quedan fijos sin compensación por JS. Se reutiliza
        // la existente en vez de crear una nueva, para no perder los nodos.
        let scrollBox = mediaPreview.querySelector('.media-scrollbox');
        if (!scrollBox) {
            scrollBox = document.createElement('div');
            scrollBox.className = 'media-scrollbox';
            mediaPreview.appendChild(scrollBox);
        }

        const MEDIA_X_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
        const MEDIA_PLAY_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg>';
        const MEDIA_PAUSE_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
        const MEDIA_IMG_BADGE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><span class="media-badge-text">Imagen</span>';
        const MEDIA_VIDEO_BADGE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg><span class="media-badge-text">Video</span>';

        // Misma altura para todas las tarjetas (8rem del CSS); el ancho sale
        // de la proporción natural de cada archivo (cover, sin deformar).
        // Al aplicarse el aspect (imagen/video ya cargado) pueden cambiar
        // las filas: se re-sincronizan los dots.
        //
        // OJO: la proporción real de un video recién creado no se conoce hasta
        // que dispara `loadedmetadata`, que es asíncrono. Como el ancho sale
        // del aspect y la altura es fija, el 4/3 inicial es HORIZONTAL: en un
        // video vertical se veía un frame apaisado antes de corregir. Con el
        // cache (mediaAspectCache, módulo scope) el re-render ya pinta el ratio
        // vertical en el primer frame; si el archivo es nuevo, la tarjeta
        // entra oculta (.is-measuring) en vez de pintar el ratio provisional.
        const fitCardAspect = (cell, w, h, key) => {
            if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
                const ratio = `${w} / ${h}`;
                if (key) mediaAspectCache.set(key, ratio);
                cell.style.aspectRatio = ratio;
                cell.classList.remove('is-measuring');
            }
            if (typeof mediaPreview._syncDots === 'function') mediaPreview._syncDots();
        };

        // Construye una tarjeta nueva. Solo se usa para archivos que no están
        // en la cache de nodos; las que ya existen se reutilizan tal cual.
        const buildMediaCell = (m, isVideo, aspectKey) => {
            const cell = document.createElement('div');
            cell.className = 'media-card';
            const cachedRatio = mediaAspectCache.get(aspectKey);
            if (cachedRatio) {
                // Ratio ya conocido: se aplica en el primer paint, sin parpadeo.
                cell.style.aspectRatio = cachedRatio;
            } else {
                // Ratio desconocido: la tarjeta queda oculta hasta medir, para
                // no pintar nunca el 4/3 provisional (que en un vertical se ve
                // como un salto a horizontal).
                cell.style.aspectRatio = '4 / 3';
                cell.classList.add('is-measuring');
                setTimeout(() => cell.classList.remove('is-measuring'), 1500);
            }

            let node;
            if (isVideo) {
                node = document.createElement('video');
                node.src = m.__resolvedUrl;
                node.playsInline = true;
                node.preload = 'metadata';
                node.removeAttribute('controls');
                node.addEventListener('loadedmetadata', () => {
                    fitCardAspect(cell, node.videoWidth, node.videoHeight, aspectKey);
                });

                // Único control del video: reproducir/pausar centrado.
                const playBtn = document.createElement('button');
                playBtn.type = 'button';
                playBtn.className = 'media-play';
                playBtn.innerHTML = MEDIA_PLAY_SVG;
                playBtn.setAttribute('aria-label', 'Reproducir video');
                const syncPlayIcon = () => {
                    const playing = !node.paused && !node.ended;
                    playBtn.innerHTML = playing ? MEDIA_PAUSE_SVG : MEDIA_PLAY_SVG;
                    playBtn.setAttribute('aria-label', playing ? 'Pausar video' : 'Reproducir video');
                };
                playBtn.onclick = (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    if (node.paused) {
                        const p = node.play();
                        if (p && typeof p.catch === 'function') p.catch(() => {});
                    } else {
                        node.pause();
                    }
                };
                node.addEventListener('play', syncPlayIcon);
                node.addEventListener('pause', syncPlayIcon);
                node.addEventListener('ended', syncPlayIcon);
                cell.appendChild(playBtn);
            } else {
                node = document.createElement('img');
                node.src = m.__resolvedUrl;
                node.alt = 'Preview';
                node.loading = 'lazy';
                if (node.complete && node.naturalWidth) {
                    fitCardAspect(cell, node.naturalWidth, node.naturalHeight, aspectKey);
                } else {
                    node.addEventListener('load', () => {
                        fitCardAspect(cell, node.naturalWidth, node.naturalHeight, aspectKey);
                    });
                }
            }

            const badge = document.createElement('span');
            badge.className = 'media-badge';
            badge.innerHTML = isVideo ? MEDIA_VIDEO_BADGE : MEDIA_IMG_BADGE;
            cell.appendChild(badge);

            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'media-remove';
            removeBtn.innerHTML = MEDIA_X_SVG;
            removeBtn.setAttribute('aria-label', isVideo ? 'Eliminar video' : 'Eliminar imagen');
            removeBtn.onclick = (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                removeMediaItemAtIndex(cell.__index);
            };

            cell.insertBefore(node, cell.firstChild);
            cell.appendChild(removeBtn);
            return cell;
        };

        const seenKeys = new Set();

        showItems.forEach((m) => {
            const isVideo = m.type === 'video';
            const aspectKey = m.__resolvedUrl;
            const nodeKey = `${m.type}|${aspectKey}`;
            seenKeys.add(nodeKey);

            // Reutiliza la tarjeta si ya existe. Es lo que evita que el <video>
            // se destruya y se reinicie al borrar otro archivo: si no está en
            // la cache (archivo nuevo o URL distinta) se construye nueva.
            let cell = mediaCardNodes.get(nodeKey);
            if (!cell) {
                cell = buildMediaCell(m, isVideo, aspectKey);
                mediaCardNodes.set(nodeKey, cell);
            }
            // El índice se corre al borrar elementos anteriores, así que la X
            // tiene que leerlo del nodo en el momento del clic.
            cell.__index = m.__index;
            // appendChild de un nodo ya presente lo mueve: deja el orden bien.
            scrollBox.appendChild(cell);
        });

        // Las que ya no están en la lista (borradas) salen del DOM y de la cache.
        mediaCardNodes.forEach((cell, key) => {
            if (seenKeys.has(key)) return;
            if (cell.parentNode) cell.parentNode.removeChild(cell);
            mediaCardNodes.delete(key);
        });

        // Puntitos por fila (scrollspy): un dot por cada fila de tarjetas.
        // Solo existen si hay más de una fila; el activo viaja con el scroll.
        let dotsWrap = mediaPreview.querySelector('.media-dots');
        if (!dotsWrap) {
            dotsWrap = document.createElement('div');
            dotsWrap.className = 'media-dots';
            dotsWrap.setAttribute('aria-hidden', 'true');
            mediaPreview.appendChild(dotsWrap);
        }
        mediaPreview._syncDots = () => {
            const cells = Array.from(mediaPreview.querySelectorAll('.media-card'));
            const rows = [];
            cells.forEach((cell) => {
                const top = cell.offsetTop;
                let row = rows.find((r) => Math.abs(r.top - top) <= 2);
                if (!row) {
                    row = { top, cells: [] };
                    rows.push(row);
                }
                row.cells.push(cell);
            });
            rows.sort((a, b) => a.top - b.top);
            if (mediaPreview._dotsIO) {
                mediaPreview._dotsIO.disconnect();
                mediaPreview._dotsIO = null;
            }
            dotsWrap.innerHTML = '';
            if (rows.length < 2) return;
            const dotEls = rows.map(() => {
                const d = document.createElement('span');
                d.className = 'media-dot';
                dotsWrap.appendChild(d);
                return d;
            });
            let activeIdx = -1;
            const setActive = (i) => {
                if (i === activeIdx) return;
                activeIdx = i;
                dotEls.forEach((d, k) => d.classList.toggle('active', k === i));
            };
            if ('IntersectionObserver' in window) {
                const io = new IntersectionObserver((entries) => {
                    entries.forEach((en) => {
                        if (en.isIntersecting) {
                            const i = Number(en.target.dataset.rowIdx);
                            if (Number.isFinite(i)) setActive(i);
                        }
                    });
                }, { root: null, rootMargin: '-45% 0px -45% 0px', threshold: 0 });
                rows.forEach((row, i) => {
                    row.cells[0].dataset.rowIdx = String(i);
                    io.observe(row.cells[0]);
                });
                mediaPreview._dotsIO = io;
            }
            setActive(0);
        };
        mediaPreview._syncDots();
    })();

    setupFormDraftAutosave();
}

let formModalId = null;
let formGeneration = 0;

// Show form en el motor GSAP (morph desde el botón). Tamaño 'form-panel'
// (mismas medidas que el .form-modal-container legacy). Sin drag (el editor
// necesita el mouse) ni autofocus (teclado en mobile).
function showForm(originEl) {
    const store = useModalStore();
    formGeneration += 1;
    formModalId = store.open(FormModal, { noDrag: true, noAutoFocus: true }, 'form-panel', originEl || formOriginElement || document.getElementById('addBtn') || null);
}

// Hooks de ciclo de vida llamados por FormModal al montar/desmontar.
// Replican el orden anterior: preparar datos -> updateFormUI -> abrir.
window.__panelFormMounted = function(rootEl) {
    const gen = formGeneration;
    // Si convive con otra modal saliente (reapertura rápida), sus ids
    // duplicados harían que getElementById pegue en la ventana vieja.
    // Se los quita a TODAS las demás ventanas; la que se va solo anima.
    try {
        const mine = rootEl && rootEl.closest ? rootEl.closest('.modal-window') : null;
        Array.from(document.querySelectorAll('.modal-window')).forEach((w) => {
            if (mine && (w === mine || w.contains(mine))) return;
            w.querySelectorAll('[id]').forEach((n) => { n.removeAttribute('id'); });
        });
    } catch (e) {}
    initRichEditor();
    updateFormUI();
    const hadDraft = restoreFormDraftIfExists();
    if (hadDraft) {
        updateFormUI();
        if (window.fireToast) {
            window.fireToast('info', 'Borrador restaurado', editingItem ? 'Tenías cambios sin guardar en este elemento.' : 'Tenías un borrador sin publicar.');
        }
    }
    setupFormDraftAutosave();
    bindFormControls();
    bindRichToolbar();
    return gen;
};

window.__panelFormUnmounted = function(gen) {
    // Destruir solo instancias huérfanas (DOM ya fuera): si el editor vigente
    // pertenece a una apertura posterior (reapertura rápida), no se toca.
    try {
        if (richEditor) {
            let connected = false;
            try { connected = !!(richEditor.view && richEditor.view.dom && richEditor.view.dom.isConnected); } catch (e) {}
            if (!connected) {
                try { if (typeof richEditor.destroy === 'function') richEditor.destroy(); } catch (e) {}
                richEditor = null;
            }
        }
    } catch (e) {}
    if (gen !== formGeneration) return;
    editingItem = null;
    formData = {};
    formOriginElement = null;
    try { cancelFileUpload(); } catch (e) {}
};

// Close form
function closeForm(arg) {
    pauseAllMediaVideos();

    if (typeof arg === 'function') {
        closeFormAnimated(arg);
        return;
    }

    if (arg && arg.preventDefault) {
        arg.preventDefault();
    }

    closeFormAnimated(null);
}

function closeFormImmediate() {
    if (formModalId != null) {
        try { useModalStore().removeModal(formModalId); } catch (e) {}
        formModalId = null;
    }
    editingItem = null;
    formData = {};
    formOriginElement = null;
}

function closeFormAnimated(done) {
    if (formModalId != null) {
        try { useModalStore().close(formModalId); } catch (e) {}
        formModalId = null;
    }
    editingItem = null;
    formData = {};
    formOriginElement = null;
    if (typeof done === 'function') setTimeout(done, 500); // Wait for animation
}

function syncFormDataFromInputs() {
    const inputTitulo = document.getElementById('inputTitulo');
    const inputContenido = document.getElementById('inputContenido');
    const inputDias = document.getElementById('inputDias');
    const checkDiasVisibilidad = document.getElementById('checkDiasVisibilidad');

    if (inputTitulo) formData.titulo = inputTitulo.value;

    if (checkDiasVisibilidad) {
        formData.dias_visibilidad_enabled = !!checkDiasVisibilidad.checked;
    }

    if (inputDias) {
        const v = parseInt(inputDias.value);
        if (Number.isFinite(v) && v > 0) formData.dias_visibilidad = v;
    }

    if (activeTab === 'noticias') {
        if (inputContenido) formData.contenido = inputContenido.value;
    } else {
        if (inputContenido) formData.descripcion = inputContenido.value;
        const inputLugar = document.getElementById('inputLugar');
        // Fecha y hora muestran texto formateado: el valor de API sale del dataset.
        formData.fecha_evento = readFechaIso();
        formData.hora_evento = readHora24();
        if (inputLugar) formData.lugar = inputLugar.value;
    }
}

function removeMediaItemAtIndex(index) {
    syncFormDataFromInputs();
    if (!Array.isArray(formData.media_items)) formData.media_items = [];
    const idx = Number(index);
    if (!Number.isFinite(idx) || idx < 0 || idx >= formData.media_items.length) return;

    const item = formData.media_items[idx];
    if (item && typeof item.url === 'string' && item.url.startsWith('blob:')) {
        try { URL.revokeObjectURL(item.url); } catch (e) { }
    }

    formData.media_items.splice(idx, 1);

    const firstImage = formData.media_items.find(m => m && m.type === 'image');
    const firstVideo = formData.media_items.find(m => m && m.type === 'video');
    formData.imagen_url = firstImage ? (firstImage.url || '') : '';
    formData.video_url = firstVideo ? (firstVideo.url || '') : '';
    formData.tipo_media = formData.media_items.length === 0 ? 'ninguno' : (firstImage && firstVideo ? 'mixed' : (firstImage ? 'imagen' : 'video'));

    // Guardar el draft inmediatamente para que la eliminación quede persistida
    if (_formDraftDebounce) clearTimeout(_formDraftDebounce);
    const d = { ...formData };
    if (Array.isArray(d.media_items)) {
        d.media_items = d.media_items.filter(m =>
            m && m.type && m.url &&
            !m.url.startsWith('blob:') &&
            (m.url.startsWith('/') || /^https?:\/\//i.test(m.url))
        );
    }
    d.__editingItemId = editingItem ? editingItem.id : null;
    DraftStorage.save(getFormDraftKey(), d);

    updateFormUI();
}

async function handleFileUpload(e, type) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    syncFormDataFromInputs();

    const uploadingIndicator = document.getElementById('uploadingIndicator');
    isUploading = true;
    uploadingIndicator.style.display = 'flex';
    uploadCancelled = false;
    uploadXhr = null;
    resetUploadProgress();

    try {
        const token = sessionStorage.getItem('session_token');
        if (!token) {
            throw new Error('No hay sesión activa');
        }

        if (!Array.isArray(formData.media_items)) formData.media_items = [];
        const normalizedType = type === 'imagen' ? 'image' : 'video';
        const totalBytes = files.reduce((acc, file) => acc + (Number(file && file.size) || 0), 0);
        let doneBytes = 0;
        followUploadProgress(0);

        for (const file of files) {
            if (uploadCancelled) {
                const cancelled = new Error('Subida cancelada');
                cancelled.name = 'AbortError';
                throw cancelled;
            }

            const uploadJson = await uploadFileWithProgress(file, token, (loaded, total) => {
                if (totalBytes > 0) {
                    followUploadProgress(((doneBytes + loaded) / totalBytes) * 100);
                } else if (total > 0) {
                    followUploadProgress((loaded / total) * 100);
                }
            });

            doneBytes += Number(file && file.size) || 0;
            followUploadProgress(totalBytes > 0 ? (doneBytes / totalBytes) * 100 : 100);
            formData.media_items.push({ type: uploadJson.type || normalizedType, url: uploadJson.url });
        }

        followUploadProgress(100);
        await settleUploadProgress();

        const firstImage = formData.media_items.find(m => m && m.type === 'image');
        const firstVideo = formData.media_items.find(m => m && m.type === 'video');
        formData.imagen_url = firstImage ? (firstImage.url || '') : '';
        formData.video_url = firstVideo ? (firstVideo.url || '') : '';
        formData.tipo_media = formData.media_items.length === 0 ? 'ninguno' : (firstImage && firstVideo ? 'mixed' : (firstImage ? 'imagen' : 'video'));

        syncFormDataFromInputs();
        updateFormUI();
    } catch (error) {
        if (error.name === 'AbortError') {
            console.log('Subida cancelada por el usuario');
            ensureSileoReady();
            if (window.fireToast) {
                window.fireToast('info', 'Subida cancelada', 'Se canceló la subida del archivo.');
            }
        } else {
            console.error('Error al subir archivo:', error);
            ensureSileoReady();
            if (window.fireToast) {
                window.fireToast('error', 'Error', error.message || 'Error al subir el archivo');
            }
        }
    } finally {
        isUploading = false;
        uploadXhr = null;
        uploadCancelled = false;
        stopUploadProgress();
        uploadingIndicator.style.display = 'none';
        try {
            if (e && e.target) e.target.value = '';
        } catch (err) {
            // noop
        }
    }
}

async function handleSave() {
    if (isSaving || isUploading) return;

    syncRichEditorToTextarea();

    const saveBtn = document.getElementById('saveBtn');
    const saveBtnText = document.getElementById('saveBtnText');

    formData.titulo = document.getElementById('inputTitulo').value;
    formData.dias_visibilidad = parseInt(document.getElementById('inputDias').value) || 30;
    formData.dias_visibilidad_enabled = !!(document.getElementById('checkDiasVisibilidad') && document.getElementById('checkDiasVisibilidad').checked);

    if (activeTab === 'noticias') {
        formData.contenido = document.getElementById('inputContenido').value;
    } else {
        formData.descripcion = document.getElementById('inputContenido').value;
        formData.fecha_evento = readFechaIso();
        formData.hora_evento = readHora24();
        formData.lugar = document.getElementById('inputLugar').value;
    }

    if (!formData.titulo) {
        ensureSileoReady();
        if (window.fireToast) {
            window.fireToast('info', 'Falta un dato', 'El título es obligatorio');
        }
        return;
    }

    if (activeTab === 'noticias' && (isRichEditorEmpty() || !formData.contenido)) {
        ensureSileoReady();
        if (window.fireToast) {
            window.fireToast('info', 'Falta un dato', 'El contenido es obligatorio');
        }
        return;
    }

    if (activeTab === 'eventos' && (isRichEditorEmpty() || !formData.descripcion)) {
        ensureSileoReady();
        if (window.fireToast) {
            window.fireToast('info', 'Falta un dato', 'La descripción es obligatoria');
        }
        return;
    }

    if (activeTab === 'eventos' && !formData.fecha_evento) {
        ensureSileoReady();
        if (window.fireToast) {
            window.fireToast('info', 'Falta un dato', 'La fecha, hora y lugar del evento son obligatorios');
        }
        return;
    }

    isSaving = true;
    saveBtn.disabled = true;
    saveBtnText.innerHTML = `
        <svg class="lucide lucide-loader-circle mm-spinner" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
        </svg>
        Guardando...
    `;

    try {
        const token = sessionStorage.getItem('session_token');
        if (!token) {
            throw new Error('No hay sesión activa');
        }

        const persistMediaItems = [];
        const sourceMediaItems = Array.isArray(formData.media_items) ? formData.media_items : [];

        for (const m of sourceMediaItems) {
            if (!m || !m.type) continue;

            if (typeof m.url === 'string' && (m.url.startsWith('/') || /^https?:\/\//i.test(m.url))) {
                persistMediaItems.push({ type: m.type, url: m.url });
                continue;
            }

            const storageId = m.storage_id ?? m.storageId;
            if (!storageId) continue;

            try {
                const record = await getMediaRecordById(storageId);
                if (!record || !record.blob) continue;

                const form = new FormData();
                form.append('file', record.blob, record.name || `media_${storageId}`);

                const uploadRes = await fetch(`${API_BASE}/media/upload.php`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    },
                    body: form,
                });

                const uploadJson = await uploadRes.json().catch(() => ({}));
                if (!uploadRes.ok || !uploadJson.success || !uploadJson.url) {
                    throw new Error(uploadJson.error || 'Error al subir el archivo');
                }

                persistMediaItems.push({ type: uploadJson.type || m.type, url: uploadJson.url });
            } catch (e) {
                // noop
            }
        }

        const apiData = {
            titulo: formData.titulo,
            media_items: persistMediaItems,
            dias_visibilidad: formData.dias_visibilidad,
            dias_visibilidad_enabled: !!formData.dias_visibilidad_enabled
        };

        if (activeTab === 'noticias') {
            apiData.contenido = formData.contenido;
        } else {
            apiData.descripcion = formData.descripcion;
            apiData.fecha_evento = formData.fecha_evento;
            apiData.hora_evento = formData.hora_evento;
            apiData.lugar = formData.lugar;
        }

        let response;
        if (editingItem) {
            response = await fetch(`${API_BASE}/${activeTab}/update.php?id=${editingItem.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(apiData)
            });
        } else {
            response = await fetch(`${API_BASE}/${activeTab}/create.php`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(apiData)
            });
        }

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || 'Error al guardar');
        }

        if (result.success) {
            if (window.fireToast) {
                const isNoticias = activeTab === 'noticias';

                if (!editingItem) {
                    const msg = isNoticias
                        ? 'La noticia fue creada correctamente'
                        : 'El evento fue creado correctamente';
                    window.fireToast('success', msg, '');
                } else {
                    const entidad = isNoticias ? 'Noticia' : 'Evento';
                    const accion = isNoticias ? 'actualizada' : 'actualizado';
                    window.fireToast('success', `${entidad} ${accion}`, 'Los cambios se guardaron correctamente.');
                }
            }

            clearFormDraft();

            closeForm(() => {
                loadData(true);
            });
        } else {
            throw new Error(result.error || 'Error al guardar');
        }
    } catch (error) {
        console.error('Error al guardar:', error);
        ensureSileoReady();
        if (window.fireToast) {
            window.fireToast('error', 'Error', error.message || 'Error al guardar. Por favor, intenta de nuevo.');
        }
    } finally {
        isSaving = false;
        saveBtn.disabled = false;
        saveBtnText.textContent = editingItem ? 'Guardar cambios' : 'Publicar';
    }
}

async function handleDelete(itemId) {
    ensureSileoReady();
    try {
        const token = sessionStorage.getItem('session_token');
        if (!token) {
            throw new Error('No hay sesión activa');
        }

        const             response = await fetch(`${API_BASE}/${activeTab}/delete.php?id=${itemId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || 'Error al eliminar');
        }

        if (result.success) {
            if (window.fireToast) {
                const tipo = activeTab === 'noticias' ? 'Noticia' : 'Evento';
                window.fireToast('error', `${tipo} eliminada`, `${tipo} eliminado correctamente.`);
            }
            loadData(true);
        } else {
            throw new Error(result.error || 'Error al eliminar');
        }
    } catch (error) {
        console.error('Error al eliminar:', error);
        if (window.fireToast) {
            window.fireToast('error', 'Error', error.message || 'Error al eliminar');
        }
    }
}

function positionDeleteModalNearOrigin(container, originEl) {
    if (!container || !originEl) return;
    const rect = originEl.getBoundingClientRect();

    container.style.position = 'absolute';
    container.style.transform = 'none';

    const margin = 12;
    const containerRect = container.getBoundingClientRect();

    let left = rect.right + margin;
    let top = rect.top;

    const vw = window.innerWidth || document.documentElement.clientWidth || 0;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;

    if (left + containerRect.width + margin > vw) {
        left = rect.left - containerRect.width - margin;
    }

    if (left < margin) left = margin;

    if (top + containerRect.height + margin > vh) {
        top = vh - containerRect.height - margin;
    }

    if (top < margin) top = margin;

    container.style.left = `${left}px`;
    container.style.top = `${top}px`;
}

let deleteModalId = null;

function closeDeleteModal(done) {
    if (deleteModalId != null) {
        try { useModalStore().close(deleteModalId); } catch (e) {}
        deleteModalId = null;
    }
    deletePendingId = null;
    deleteOriginElement = null;
    if (typeof done === 'function') done();
}

function openDeleteModal(itemId, originEl) {
    deletePendingId = itemId;
    deleteOriginElement = originEl || null;

    const tipo = activeTab === 'noticias' ? 'Noticia' : 'Evento';
    const articulo = activeTab === 'noticias' ? 'esta' : 'este';

    deleteModalId = openDeleteConfirm({
        title: `Eliminar ${tipo}`,
        message: `Estas seguro de eliminar ${articulo} "${tipo}"`,
        absolute: true,
        originEl: originEl || null,
        onConfirm: () => {
            const id = deletePendingId;
            closeDeleteModal(() => {
                if (id != null && id !== '') handleDelete(Number(id));
            });
        },
    });
}

window.openDeleteModal = openDeleteModal;
window.closeDeleteModal = closeDeleteModal;
window.positionDeleteModalNearOrigin = positionDeleteModalNearOrigin;window.closeForm = closeForm;window.openEditForm = openEditForm;
