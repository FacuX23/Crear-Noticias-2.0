// URLs del backend corriendo bajo XAMPP en subcarpeta.
// import.meta.env.BASE_URL viene de vite.config (dev: '/', build: '/Crear-Noticias-2.0/'),
// asi los fetch funcionan igual en `npm run dev` (proxy) y en XAMPP (archivos reales).
const BASE = import.meta.env.BASE_URL || '/';

function join(base, path) {
    return `${base.replace(/\/+$/, '')}/${String(path).replace(/^\/+/, '')}`;
}

export const API_BASE = join(BASE, 'api');
export const apiUrl = (path) => join(API_BASE, path);
export const HOME_URL = BASE.endsWith('/') ? BASE : `${BASE}/`;
export const PANEL_URL = join(BASE, 'panel');
