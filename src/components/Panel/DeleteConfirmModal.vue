<script setup>
// Confirmación genérica de borrado con el look de panel.css
// (.delete-modal-content y botones). Sin <style>: usa panel.css tal cual,
// mismo tamaño que .delete-modal-container vía size 'delete-confirm'.
const props = defineProps({
  title: { type: String, default: 'Eliminar' },
  message: { type: String, default: '' },
  cancelLabel: { type: String, default: 'No' },
  confirmLabel: { type: String, default: 'Si' },
  onConfirm: { type: Function, default: null },
})

const emit = defineEmits(['close'])

function confirm() {
  if (typeof props.onConfirm === 'function') props.onConfirm()
}
</script>

<template>
  <div class="delete-modal-content">
    <div class="delete-modal-icon">
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    </div>
    <h2 class="delete-modal-title">{{ title }}</h2>
    <p class="delete-modal-subtitle">{{ message }}</p>
    <div class="delete-modal-buttons">
      <button type="button" class="delete-btn-cancel variant-glass" @click="emit('close')"><span>{{ cancelLabel }}</span></button>
      <button type="button" class="delete-btn-confirm" @click="confirm">{{ confirmLabel }}</button>
    </div>
  </div>
</template>
