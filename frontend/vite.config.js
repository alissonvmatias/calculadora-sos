import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    // Em desenvolvimento, as chamadas /api vão para o FastAPI local.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
