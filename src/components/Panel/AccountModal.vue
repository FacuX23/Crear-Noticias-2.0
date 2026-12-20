<script setup>
// Mi Cuenta: mismo contenido y clases que el #accountModal legacy
// (email/rol readonly, nombre editable, Cancelar/Guardar).
// Sin <style>: usa panel.css tal cual. Tamaño 'cuenta' (32rem).
import { ref, onMounted } from 'vue'
import { apiUrl } from '../api.js'

const emit = defineEmits(['close'])

const email = ref('-')
const nombre = ref('')
const rol = ref('-')
const saving = ref(false)

function roleLabel(raw) {
  if (raw === 'alumno') return 'Alumno'
  if (raw === 'director') return 'Director'
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '-'
}

function readUserInfo() {
  try {
    return JSON.parse(sessionStorage.getItem('user_info') || 'null')
  } catch (e) {
    return null
  }
}

onMounted(() => {
  const userInfo = readUserInfo()
  if (!userInfo) return
  email.value = userInfo.email || userInfo.correo || '-'
  nombre.value = userInfo.nombre || userInfo.usuario || ''
  rol.value = roleLabel((userInfo.rol || '').trim().toLowerCase())
})

async function save() {
  const token = sessionStorage.getItem('session_token')
  if (!token) {
    if (window.fireToast) window.fireToast('error', 'Sesión', 'No hay sesión activa')
    return
  }
  const name = nombre.value.trim()
  if (!name) {
    if (window.fireToast) window.fireToast('info', 'Revisá el nombre', 'Nombre inválido')
    return
  }
  saving.value = true
  try {
    const response = await fetch(apiUrl('usuarios/update_nombre.php'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ nombre: name })
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.success) {
      if (response.status === 409) {
        if (window.fireToast) window.fireToast('warning', 'Nombre de usuario', 'Ese nombre ya está en uso. Elegí otro.')
        return
      }
      throw new Error(result.error || 'Error al guardar cambios')
    }
    if (result.usuario) {
      sessionStorage.setItem('user_info', JSON.stringify(result.usuario))
      email.value = result.usuario.email ? String(result.usuario.email) : ''
    }
    if (window.fireToast) window.fireToast('success', 'Nombre de usuario', 'Tu nombre de usuario se actualizó correctamente.')
    emit('close')
  } catch (error) {
    console.error('Error al guardar cuenta:', error)
    if (window.fireToast) window.fireToast('error', 'Error', error.message || 'Error al guardar cambios')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="modal-content">
    <div class="modal-header">
      <div class="modal-icon-wrapper">
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
          <circle cx="12" cy="7" r="4"></circle>
        </svg>
      </div>
      <div>
        <h2 class="modal-title">Mi Cuenta</h2>
        <p class="modal-subtitle">Gestiona tu información personal</p>
      </div>
    </div>
    <div class="modal-form">
      <div class="form-group">
        <label class="form-label">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect width="20" height="16" x="2" y="4" rx="2"></rect>
            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
          </svg>
          Correo electrónico
        </label>
        <div class="form-input-readonly" id="userEmail">{{ email }}</div>
        <p class="form-hint">Este campo no se puede modificar</p>
      </div>
      <div class="form-group">
        <label class="form-label">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
          Nombre
        </label>
        <input type="text" id="nombreUsuario" class="form-input" placeholder="Ingresa tu nombre de usuario" v-model="nombre" @keydown.enter.prevent="save" />
        <p class="form-hint">Este nombre aparecerá en tus publicaciones</p>
      </div>
      <div class="form-group">
        <label class="form-label">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user-cog"><path d="M10 15H6a4 4 0 0 0-4 4v2"/><path d="m14.305 16.53.923-.382"/><path d="m15.228 13.852-.923-.383"/><path d="m16.852 12.228-.383-.923"/><path d="m16.852 17.772-.383.924"/><path d="m19.148 12.228.383-.923"/><path d="m19.53 18.696-.382-.924"/><path d="m20.772 13.852.924-.383"/><path d="m20.772 16.148.924.383"/><circle cx="18" cy="15" r="3"/><circle cx="9" cy="7" r="4"/></svg>
          Tipo de usuario
        </label>
        <div class="form-input-readonly" id="userTipo">{{ rol }}</div>
        <p class="form-hint">Este campo no se puede modificar</p>
      </div>
    </div>
    <div class="modal-buttons">
      <button class="btn-cancel" type="button" @click="emit('close')">
        Cancelar
      </button>
      <button class="btn-save" type="button" :disabled="saving" @click="save">
        <svg v-show="saving" id="saveSpinner" class="lucide lucide-loader-circle mm-spinner" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
        Guardar cambios
      </button>
    </div>
  </div>
</template>
