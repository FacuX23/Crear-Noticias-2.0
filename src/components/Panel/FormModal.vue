<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

let formGen = null
const formRoot = ref(null)

onMounted(() => {
    if (window.__panelFormMounted) formGen = window.__panelFormMounted(formRoot.value)
})

onUnmounted(() => {
    if (window.__panelFormUnmounted) window.__panelFormUnmounted(formGen)
})
</script>

<template>
  <div id="formContainer" ref="formRoot">
                        <div class="form-card">
                            <!-- Close Button -->
                            <button class="modal-close-btn" onclick="closeForm(event)" type="button"
                                aria-label="Cerrar formulario">
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"
                                    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                                    stroke-linejoin="round">
                                    <line x1="18" y1="6" x2="6" y2="18"></line>
                                    <line x1="6" y1="6" x2="18" y2="18"></line>
                                </svg>
                            </button>
                            <h2 class="form-title" id="formTitle">Nueva Noticia</h2>

                            <div class="form-content">
                                <!-- Título -->
                                <div class="form-group">
                                    <label class="form-label">Título</label>
                                    <input type="text" id="inputTitulo" class="form-input" placeholder="Título...">
                                </div>

                                <!-- Contenido/Descripción -->
                                <div class="form-group">
                                    <label class="form-label" id="labelContenido">Contenido</label>
                                    <div class="rich-editor-wrapper">
                                        <div class="tiptap-toolbar" id="richToolbar" role="toolbar" aria-label="Formato de texto">
                                            <button type="button" data-cmd="undo" title="Deshacer">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-undo-2"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>
                                            </button>
                                            <button type="button" data-cmd="redo" title="Rehacer">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-redo-2"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/></svg>
                                            </button>
                                            <span class="tiptap-sep"></span>
                                            <button type="button" data-cmd="zoom-out" title="Reducir zoom">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-minus"><path d="M5 12h14"/></svg>
                                            </button>
                                            <span class="tip-wrap">
                                                <button type="button" data-cmd="zoom-menu" class="tiptap-zoom" id="zoomLabel" title="Zoom">100%</button>
                                                <span class="tip-pop tip-zoompop" id="zoomPop">
                                                    <input id="zoomInput" class="tip-zoominput" value="100%" inputmode="numeric" autocomplete="off" spellcheck="false" />
                                                    <button type="button" data-cmd="zoom-fit">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
                                                        <span>Ajustar a la página</span>
                                                    </button>
                                                    <button type="button" data-zoom="40"><span>40%</span></button>
                                                    <button type="button" data-zoom="50"><span>50%</span></button>
                                                    <button type="button" data-zoom="75"><span>75%</span></button>
                                                    <button type="button" data-zoom="90"><span>90%</span></button>
                                                    <button type="button" data-zoom="100"><span>100%</span></button>
                                                    <button type="button" data-zoom="125"><span>125%</span></button>
                                                    <button type="button" data-zoom="150"><span>150%</span></button>
                                                    <button type="button" data-zoom="175"><span>175%</span></button>
                                                    <button type="button" data-zoom="200"><span>200%</span></button>
                                                </span>
                                            </span>
                                            <button type="button" data-cmd="zoom-in" title="Aumentar zoom">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plus"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                                            </button>
                                            <span class="tiptap-sep"></span>
                                            <span class="tip-wrap">
                                                <button type="button" data-cmd="style-menu" title="Tipo de texto">
                                                    <span id="styleLabel">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-heading-1"><path d="M4 12h8"/><path d="M4 18V6"/><path d="M12 18V6"/><path d="m17 12 3-2v8"/></svg>
                                                    </span>
                                                    <svg class="tip-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                                                </button>
                                                <span class="tip-pop" id="stylePop">
                                                    <button type="button" data-cmd="paragraph"><span class="tip-h">P</span><span>Parrafo</span></button>
                                                    <button type="button" data-cmd="h1"><span class="tip-h">H1</span><span>Encabezado 1</span></button>
                                                    <button type="button" data-cmd="h2"><span class="tip-h">H2</span><span>Encabezado 2</span></button>
                                                    <button type="button" data-cmd="h3"><span class="tip-h">H3</span><span>Encabezado 3</span></button>
                                                    <button type="button" data-cmd="h4"><span class="tip-h">H4</span><span>Encabezado 4</span></button>
                                                </span>
                                            </span>
                                                                                        <span class="tip-wrap">
                                                <button type="button" data-cmd="lists-menu" title="Listas">
                                                    <span data-listicon="bullet">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="18" r="1.4" fill="currentColor" stroke="none"/><line x1="10" y1="6" x2="20" y2="6"/><line x1="10" y1="12" x2="20" y2="12"/><line x1="10" y1="18" x2="20" y2="18"/></svg>
                                                    </span>
                                                    <span data-listicon="ordered" style="display:none">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="10" y1="6" x2="20" y2="6"/><line x1="10" y1="12" x2="20" y2="12"/><line x1="10" y1="18" x2="20" y2="18"/><text x="2" y="8" font-size="7" fill="currentColor" stroke="none">1</text><text x="2" y="14" font-size="7" fill="currentColor" stroke="none">2</text><text x="2" y="20" font-size="7" fill="currentColor" stroke="none">3</text></svg>
                                                    </span>
                                                    <span data-listicon="task" style="display:none">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m9 12 2 2 4-4"/></svg>
                                                    </span>
                                                    <svg class="tip-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                                                </button>
                                                <span class="tip-pop" id="listsPop">
                                                    <button type="button" data-cmd="bullet">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="18" r="1.4" fill="currentColor" stroke="none"/><line x1="10" y1="6" x2="20" y2="6"/><line x1="10" y1="12" x2="20" y2="12"/><line x1="10" y1="18" x2="20" y2="18"/></svg>
                                                        <span>Lista con viñetas</span>
                                                    </button>
                                                    <button type="button" data-cmd="ordered">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="10" y1="6" x2="20" y2="6"/><line x1="10" y1="12" x2="20" y2="12"/><line x1="10" y1="18" x2="20" y2="18"/><text x="2" y="8" font-size="7" fill="currentColor" stroke="none">1</text><text x="2" y="14" font-size="7" fill="currentColor" stroke="none">2</text><text x="2" y="20" font-size="7" fill="currentColor" stroke="none">3</text></svg>
                                                        <span>Lista ordenada</span>
                                                    </button>
                                                    <button type="button" data-cmd="task">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m9 12 2 2 4-4"/></svg>
                                                        <span>lista de tareas</span>
                                                    </button>
                                                </span>
                                            </span>
                                            <span class="tiptap-sep"></span>
                                            <button type="button" data-cmd="bold" title="Negrita">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-bold"><path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/></svg>
                                            </button>
                                            <button type="button" data-cmd="italic" title="Cursiva"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-italic"><line x1="19" x2="10" y1="4" y2="4"/><line x1="14" x2="5" y1="20" y2="20"/><line x1="15" x2="9" y1="4" y2="20"/></svg></button>
                                            <button type="button" data-cmd="strike" title="Tachado">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-strikethrough"><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" x2="20" y1="12" y2="12"/></svg>
                                            </button>
                                            <button type="button" data-cmd="underline" title="Subrayado">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-underline"><path d="M6 4v6a6 6 0 0 0 12 0V4"/><line x1="4" x2="20" y1="20" y2="20"/></svg>
                                            </button>
                                            <span class="tip-wrap">
                                                <button type="button" data-cmd="highlight-menu" title="Resaltar">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-highlighter"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>
                                                </button>
                                                <span class="tip-pop tip-colors" id="hlPop">
                                                    <button type="button" data-hl="#dcfce7" title="Verde" style="--hl:#dcfce7"></button>
                                                    <button type="button" data-hl="#e0f2fe" title="Celeste" style="--hl:#e0f2fe"></button>
                                                    <button type="button" data-hl="#ffe4e6" title="Rosa" style="--hl:#ffe4e6"></button>
                                                    <button type="button" data-hl="#f3e8ff" title="Violeta" style="--hl:#f3e8ff"></button>
                                                    <button type="button" data-hl="#fef9c3" title="Amarillo" style="--hl:#fef9c3"></button>
                                                    <button type="button" data-hl="" title="Sin resaltado" class="tip-none">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><line x1="5.5" y1="5.5" x2="18.5" y2="18.5"/></svg>
                                                    </button>
                                                </span>
                                            </span>

                                            <span class="tiptap-sep"></span>
                                            <button type="button" data-cmd="align-left" title="Alinear a la izquierda">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-text-align-start"><path d="M21 5H3"/><path d="M15 12H3"/><path d="M17 19H3"/></svg>
                                            </button>
                                            <button type="button" data-cmd="align-center" title="Centrar">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-text-align-center"><path d="M21 5H3"/><path d="M17 12H7"/><path d="M19 19H5"/></svg>
                                            </button>
                                            <button type="button" data-cmd="align-right" title="Alinear a la derecha">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-text-align-end"><path d="M21 5H3"/><path d="M21 12H9"/><path d="M21 19H7"/></svg>
                                            </button>
                                            <button type="button" data-cmd="align-justify" title="Justificar">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-text-align-justify"><path d="M3 5h18"/><path d="M3 12h18"/><path d="M3 19h18"/></svg>
                                            </button>
                                            <span class="tip-wrap">
                                                <button type="button" data-cmd="link-menu" title="Enlace">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-link"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                                                </button>
                                                <span class="tip-pop tip-linkpop" id="linkPop">
                                                    <input id="linkInput" class="tip-zoominput" value="https://" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://" />
                                                    <span class="tip-linkrow">
                                                        <button type="button" data-link-apply title="Aplicar enlace"><span>Aplicar</span></button>
                                                        <button type="button" data-link-remove title="Quitar enlace"><span>Quitar</span></button>
                                                    </span>
                                                </span>
                                            </span>
                                            <button type="button" data-cmd="clean" title="Quitar formato">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-remove-formatting"><path d="M4 7V4h16v3"/><path d="M5 20h6"/><path d="M13 4 8 20"/><path d="m15 15 5 5"/><path d="m20 15-5 5"/></svg>
                                            </button>
                                        </div>
                                        <div id="richEditor" class="rich-editor"></div>
                                        <textarea id="inputContenido" class="form-textarea" rows="4"
                                            placeholder="Escribe aquí..." style="display:none;"></textarea>
                                    </div>
                                </div>

                                <!-- Campos de Evento (ocultos por defecto) -->
                                <div id="eventoFields" class="evento-fields" style="display: none;">
                                    <!-- El input es el único elemento visible, así que comparte tipografía y
     estilos con el resto de los .form-input (incluido inputHora). Muestra la
     fecha formateada y guarda el ISO que espera la API en dataset.iso: un
     input de texto no puede mostrar dos valores a la vez. El ícono es decorativo
     y no intercepta el clic, así que el click cae en el input y abre el calendario. -->
                                    <div class="form-group">
                                        <label class="form-label">Fecha</label>
                                        <div class="fecha-field">
                                            <input type="text" id="inputFecha" class="form-input fecha-input" readonly
                                                placeholder="Seleccionar fecha" autocomplete="off" aria-haspopup="dialog">
                                            <svg class="fecha-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18"
                                                viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                                                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                                <path d="M8 2v4" />
                                                <path d="M16 2v4" />
                                                <rect width="18" height="18" x="3" y="4" rx="2" />
                                                <path d="M3 10h18" />
                                            </svg>
                                        </div>
                                    </div>
                                    <!-- Misma idea que la fecha: el input es el único elemento visible (comparte
     estilos con los demás .form-input) y muestra la hora en 12h, guardando el
     "HH:MM" en 24h que espera la API en dataset.hora. -->
                                    <div class="form-group">
                                        <label class="form-label">Hora</label>
                                        <div class="hora-field">
                                            <input type="text" id="inputHora" class="form-input hora-input" readonly
                                                placeholder="Seleccionar hora" autocomplete="off" aria-haspopup="dialog">
                                            <svg class="hora-field-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18"
                                                viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                                                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                                <circle cx="12" cy="12" r="10" />
                                                <polyline points="12 6 12 12 16 14" />
                                            </svg>
                                        </div>
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Lugar</label>
                                        <input type="text" id="inputLugar" class="form-input"
                                            placeholder="Lugar del evento...">
                                    </div>
                                </div>

                                <!-- Media Upload -->
                                <div class="form-group">
                                    <label class="form-label">Media (opcional)</label>
                                    <div class="media-upload-grid">
                                        <label class="media-upload-box" id="imageUploadBox">
                                            <input type="file" id="inputImagen" accept="image/*" multiple
                                                style="display: none;">
                                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                                                stroke="currentColor" stroke-width="2" stroke-linecap="round"
                                                stroke-linejoin="round">
                                                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                                                <circle cx="9" cy="9" r="2"></circle>
                                                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
                                            </svg>
                                            <span>Subir Imagen</span>
                                        </label>
                                        <label class="media-upload-box" id="videoUploadBox">
                                            <input type="file" id="inputVideo" accept="video/*" multiple
                                                style="display: none;">
                                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                                                stroke="currentColor" stroke-width="2" stroke-linecap="round"
                                                stroke-linejoin="round">
                                                <polygon points="23 7 16 12 23 17 23 7"></polygon>
                                                <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
                                            </svg>
                                            <span>Subir Video</span>
                                        </label>
                                    </div>
                                    <div id="uploadingIndicator" class="uploading-indicator" style="display: none;" role="status" aria-live="polite">
                                        <div class="upload-pill">
                                            <span class="upload-cloud" aria-hidden="true">
                                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                                    <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path>
                                                    <path d="M12 12v9"></path>
                                                    <path d="m16 16-4-4-4 4"></path>
                                                </svg>
                                            </span>
                                            <span class="upload-text">Subiendo archivo...</span>
                                            <span id="uploadingPercent" class="upload-percent">0%</span>
                                        </div>
                                        <button type="button" class="btn-cancel-upload"
                                            onclick="cancelFileUpload()" aria-label="Cancelar subida">
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                                <path d="M18 6 6 18"></path>
                                                <path d="m6 6 12 12"></path>
                                            </svg>
                                            <span>Cancelar</span>
                                        </button>
                                    </div>
                                    <div id="mediaPreview" class="media-preview" style="display: none;"></div>
                                </div>

                                <!-- Días de visibilidad -->
                                <div class="form-group">
                                    <label class="form-label dias-label" for="inputDias">
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                            stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                                            class="dias-label-icon" aria-hidden="true">
                                            <circle cx="12" cy="12" r="10"></circle>
                                            <polyline points="12 6 12 12 16 14"></polyline>
                                        </svg>
                                        Días de visibilidad
                                    </label>
                                    <div class="dias-stepper" data-min="1" data-max="365" data-fallback="30">
                                        <button type="button" class="dias-stepper-btn" data-dias-step="-1"
                                            aria-label="Quitar un día">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                                stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                                                aria-hidden="true">
                                                <line x1="5" x2="19" y1="12" y2="12"></line>
                                            </svg>
                                        </button>
                                        <input type="number" id="inputDias" class="dias-stepper-value" min="1" max="365"
                                            value="30" inputmode="numeric" aria-label="Días de visibilidad">
                                        <button type="button" class="dias-stepper-btn" data-dias-step="1"
                                            aria-label="Agregar un día">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                                stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                                                aria-hidden="true">
                                                <line x1="12" x2="12" y1="5" y2="19"></line>
                                                <line x1="5" x2="19" y1="12" y2="12"></line>
                                            </svg>
                                        </button>
                                    </div>
                                    <label class="form-label"
                                        style="display: flex; align-items: center; gap: 10px; margin-top: 10px; font-weight: 600;">
                                        <input type="checkbox" id="checkDiasVisibilidad"
                                            style="width: 18px; height: 18px;">
                                        Habilitar días de visibilidad
                                    </label>
                                    <p class="form-hint" id="hintDias">Se eliminará automáticamente después de 30 días
                                    </p>
                                </div>

                                <!-- Buttons -->
                                <div class="form-buttons">
                                    <button id="cancelBtn" class="btn-secondary">Cancelar</button>
                                    <button id="saveBtn" class="btn-primary">
                                        <span id="saveBtnText">Publicar</span>
                                    </button>
                                </div>
                            </div>
                        </div>
  </div>
</template>
