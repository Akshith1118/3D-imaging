import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/examples/jsm/exporters/')) {
            return 'three-exporters'
          }
          if (id.includes('/node_modules/three/')) return 'three-vendor'
          if (id.includes('/node_modules/')) return 'vendor'
        },
      },
    },
  },
})
