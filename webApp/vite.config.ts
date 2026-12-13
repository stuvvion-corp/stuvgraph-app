import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// El panel se publica en https://studio.stuvvion.com/{tenant} (dominio propio): base '/'.
export default defineConfig({
  root: '.',
  base: '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Las pantallas del CMS usan @inertiajs/react; aquí lo atiende el adaptador del Studio sobre la API.
      '@inertiajs/react': fileURLToPath(new URL('./src/inertia/index.tsx', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  // 8082: 8080 es Management y 8081 el panel de manager.
  server: { port: 8082, strictPort: true },
});
