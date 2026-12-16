import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const apiUrl = (process.env.VITE_API_URL ?? env.VITE_API_URL ?? '').trim()
    if (!apiUrl) {
      throw new Error(
        'VITE_API_URL is required for production and preview builds. Set VITE_API_URL to the backend API URL, for example https://footly-api.onrender.com.',
      )
    }
  }

  return {
    plugins: [react()],
  }
})
