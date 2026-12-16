
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,

    // Allow ngrok public access
    allowedHosts: [
      'adaf-2401-4900-cc3b-cece-e063-7e51-ab7e-9fb4.ngrok-free.app',
    ],

    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
