import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],

  // ─── PRODUCCIÓN: base para que los assets apunten a /Crear-Noticias-2.0/ ───
  base: '/Crear-Noticias-2.0/',

  build: {
    // Los archivos compilados van a ./dist  (por defecto ya es 'dist')
    outDir: 'dist',
  },

  // ─── DESARROLLO: proxy para que las llamadas a la API lleguen a XAMPP ───
  server: {
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost/Crear-Noticias-2.0',
        changeOrigin: true,
      },
      '^/.*\\.php$': {
        target: 'http://localhost/Crear-Noticias-2.0',
        changeOrigin: true,
      }
    }
  }
})
