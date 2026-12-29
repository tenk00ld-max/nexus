import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

const bundle = { externalizeDeps: { exclude: ['@nexus/core', '@nexus/blackhole'] } }
export default defineConfig({
  main: { build: bundle },
  preload: { build: { ...bundle, rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: { plugins: [react(), tailwind()] }
})
