import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      // Dev-only: the client calls /api/*; the compose stack serves the
      // API on :8080 without the prefix.
      '/api': {
        target: 'http://localhost:8484',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
