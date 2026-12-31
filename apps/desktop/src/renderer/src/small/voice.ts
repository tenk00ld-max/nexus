import { env, pipeline } from '@huggingface/transformers'
import wasm from '../../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url'
import mjs from '../../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url'

declare global { interface Window { ear: { ready(error: string | null): void; heard(id: number, text: string | null, error: string | null): void; onSound(f: (id: number, sound: Float32Array, language: string) => void): void } } }
env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = '/models/'; env.useBrowserCache = false
const ort = env.backends.onnx.wasm!; ort.wasmPaths = { wasm: new URL(wasm, location.href).href, mjs: new URL(mjs, location.href).href }; ort.numThreads = Math.max(1, Math.min(8, navigator.hardwareConcurrency - 1))
/** The better model on the graphics card. The smaller one where there is none, or where it failed before. */
const load = (async () => {
  const card = !location.search && await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null)
  if (card) try { return await pipeline('automatic-speech-recognition', 'whisper-small', { dtype: 'q4', device: 'webgpu' }) } catch (e) { console.warn('voice: no graphics card', e) }
  return pipeline('automatic-speech-recognition', 'whisper-base', { dtype: 'q8', device: 'wasm' })
})()
load.then(async hear => {
  let turn = Promise.resolve()
  window.ear.onSound((id, sound, language) => { turn = turn.then(async () => { try { const r = await hear(sound, { language, task: 'transcribe' }); window.ear.heard(id, [r].flat().map(x => x.text).join(' '), null) } catch (e) { window.ear.heard(id, null, String(e)) } }) })
  window.ear.ready(null)
}, e => window.ear.ready(String(e?.stack ?? e)))
