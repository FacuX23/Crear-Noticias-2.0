<script setup>
import { onMounted } from 'vue'
import { initHeader } from './components/header.js'
import ModalHost from './components/ModalHost.vue'

onMounted(() => {
  initHeader()
})
</script>

<template>
  <router-view></router-view>
  <ModalHost />
</template>
