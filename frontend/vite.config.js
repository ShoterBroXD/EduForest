import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo (npm run dev) Vite reenvía /api y /ws a la API en el puerto 8080.
// En Docker lo hace el servidor web en Go (cmd/web).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': { target: 'ws://localhost:8080', ws: true },
    },
  },
  build: { chunkSizeWarningLimit: 900 },
})
