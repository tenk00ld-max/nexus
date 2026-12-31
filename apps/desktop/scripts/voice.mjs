// Brings the Whisper models that NEXUS ships with, once, into apps/desktop/voice. Pinned to one version and checked, so every installer holds the same files.
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const VERSIONS = { 'whisper-small': '36050c46d777d46dc4b5f43f6d90574fc38f8732', 'whisper-base': '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c' }, to = join(import.meta.dirname, '../voice')
// The better one runs on the graphics card. The small one is for PCs whose card cannot do it: there, the better one would take three times as long as the speech.
const FILES = {
  'whisper-small/config.json': '457854d452f17661e197d74aee12b8e74fb75ba30ebfaa7426d0d61ea1e08a18',
  'whisper-small/generation_config.json': 'f538b28220c6a6d6f1af1458d4141cacb4ef4963df3de98a19490440c412ddf0',
  'whisper-small/preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'whisper-small/tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'whisper-small/tokenizer_config.json': '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce',
  'whisper-small/onnx/encoder_model_q4.onnx': '9f088ad0fe15ba2cf094c9fb22ac7fe1111fc9ef317c1e4d1f6a3bca38a931ba',
  'whisper-small/onnx/decoder_model_merged_q4.onnx': '795c61b344576719c2b249cc9911c78b4cc552c8c6a5407be21a3380a0791b13',
  'whisper-base/config.json': 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b',
  'whisper-base/generation_config.json': '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0',
  'whisper-base/preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'whisper-base/tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'whisper-base/tokenizer_config.json': '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573',
  'whisper-base/onnx/encoder_model_quantized.onnx': '5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46',
  'whisper-base/onnx/decoder_model_merged_quantized.onnx': 'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b'
}
const hash = async f => { const h = createHash('sha256'); await pipeline(createReadStream(f), h); return h.digest('hex') }
await Promise.all(Object.entries(FILES).map(async ([name, sum]) => {
  const f = join(to, name); if (existsSync(f) && await hash(f) === sum) return
  mkdirSync(dirname(f), { recursive: true }); const [model, ...path] = name.split('/'), r = await fetch(`https://huggingface.co/onnx-community/${model}/resolve/${VERSIONS[model]}/${path.join('/')}`); if (!r.ok) throw new Error(`${name}: ${r.status}`)
  await pipeline(Readable.fromWeb(r.body), createWriteStream(`${f}.part`)); const got = await hash(`${f}.part`); if (got !== sum) throw new Error(`${name}: wrong content ${got}`)
  renameSync(`${f}.part`, f); console.log('got', name)
}))
