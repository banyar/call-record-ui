import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Two pages: widget.html (iframe on the RT ticket page) and admin.html
// (question admin). index.html is the developer launcher, built too so the
// same bundle can be checked with `vite preview`.
// In development, /api and /dev go to the callrecord-dev server of
// rt-external-api (frontiir/cmd/callrecord-dev), so there is no CORS.
const devApi = process.env.CALL_RECORD_DEV_API ?? 'http://127.0.0.1:8090'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: {
    port: 5173,
    proxy: { '/api': devApi, '/dev': devApi },
  },
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        widget: resolve(import.meta.dirname, 'widget.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
      },
    },
  },
  test: {
    environment: 'jsdom',
  },
})
