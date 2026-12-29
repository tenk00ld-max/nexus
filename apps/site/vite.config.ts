import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({ base: './', build: { rollupOptions: { input: ['index', 'docs', 'privacy', 'legal', 'contact'].map(p => resolve(import.meta.dirname, `${p}.html`)) } } })
