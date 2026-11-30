import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

const frontendRoot = fileURLToPath(new URL('.', import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // A fresh checkout must work before a local .env file has been created.
  const env = loadEnv(mode, frontendRoot)
  const apiPath = env.VITE_API_PATH?.trim() || 'http://localhost:3000/api'

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_API_PATH': JSON.stringify(apiPath),
    },
  }
})
