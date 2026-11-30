import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production'
  }
  return {
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:6767',
        changeOrigin: true,
      },
      '/race_data': {
        target: 'http://127.0.0.1:6767',
        changeOrigin: true,
      },
      '/set_flag': {
        target: 'http://127.0.0.1:6767',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:6767',
        ws: true,
      },
      '/ws_cef': {
        target: 'ws://127.0.0.1:6767',
        ws: true,
      },
      '/static': {
        target: 'http://127.0.0.1:6767',
        changeOrigin: true,
      },
      '/auth': {
        target: 'http://127.0.0.1:6767',
        changeOrigin: true,
      },
    },
  },
  }
})
