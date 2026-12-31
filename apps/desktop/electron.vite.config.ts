import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

const bundle = { externalizeDeps: { exclude: ['@nexus/core', '@nexus/blackhole', '@nexus/buddy'] } }
// The window may load its own files only. Left out in development, where Vite needs inline scripts.
const csp = { name: 'csp', apply: 'build' as const, transformIndexHtml: (html: string, { filename }: { filename: string }) => filename.endsWith('voice.html') ? html : html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src data:; font-src 'self' data:; frame-src nexus-page:; base-uri 'none'; form-action 'none'">`) }
export default defineConfig({
  main: { build: bundle, define: { __REPOSITORY__: JSON.stringify(process.env.NEXUS_REPOSITORY ?? 'tenk00ld-max/nexus') } },
  preload: { build: { ...bundle, rollupOptions: { input: Object.fromEntries(['index', 'small', 'voice'].map(n => [n, `src/preload/${n}.ts`])), output: { format: 'cjs', entryFileNames: '[name].cjs' } } } },
  renderer: { build: { rollupOptions: { input: Object.fromEntries(['index', 'desk', 'quick', 'voice'].map(n => [n, `src/renderer/${n}.html`])) } }, assetsInclude: ['**/*.glb'], plugins: [react(), tailwind(), csp] }
})
