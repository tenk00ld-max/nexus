/** Things an answer contains that are worth keeping: pages, drawings, long code, links to published work. */
export type Kind = 'site' | 'image' | 'video' | 'app' | 'code' | 'file' | 'link'
export interface Piece { kind: Kind; name: string; text: string }

const EXT: Record<string, string> = { typescript: 'ts', javascript: 'js', python: 'py', markdown: 'md', shell: 'sh', bash: 'sh', csharp: 'cs', 'c++': 'cpp', rust: 'rs', ruby: 'rb', yml: 'yaml', text: 'txt' }
const KINDS: [Kind, RegExp][] = [['site', /\.html?$/i], ['image', /\.(png|jpe?g|gif|webp|svg)$/i], ['video', /\.(mp4|webm|mov)$/i], ['app', /\.(exe|msi|apk|dmg|appimage|jar)$/i], ['code', /\.(tsx?|jsx?|mjs|cjs|py|css|scss|json|rs|go|java|kt|c|h|cpp|cs|rb|php|sh|ps1|bat|sql|ya?ml|toml|lua|swift|vue|svelte)$/i]]
export const kindOf = (path: string): Kind => KINDS.find(([, r]) => r.test(path))?.[0] ?? 'file'

/** `count` numbers the pieces of a conversation, so that two never share a name. */
export function pieces(text: string, count = 0): Piece[] {
  const out: Piece[] = []
  for (const m of text.matchAll(/^( {0,3})(`{3,}|~{3,})([^\n`]*)\n([\s\S]*?)\n\1\2[`~]*[ \t]*$/gm)) {
    const lang = m[3]!.trim().split(/\s/)[0]!.toLowerCase(), body = m[4]!, site = lang === 'html' || /^\s*<!doctype html/i.test(body), svg = lang === 'svg' || /^\s*<svg[\s>]/i.test(body)
    if (!site && !svg && body.split('\n').length < 8) continue // a short example is not a thing that was made
    const ext = site ? 'html' : svg ? 'svg' : (EXT[lang] ?? (/^[a-z0-9]{1,8}$/.test(lang) ? lang : 'txt')), title = site ? /<title>([^<]{1,60})<\/title>/i.exec(body)?.[1]?.trim() : undefined
    out.push({ kind: site ? 'site' : svg ? 'image' : 'code', name: `${title?.replace(/[\\/:*?"<>|]/g, '') || `${site ? 'page' : svg ? 'image' : 'code'}-${count + out.length + 1}`}.${ext}`, text: body })
  }
  for (const m of new Set(text.match(/https:\/\/(?:www\.)?claude\.ai\/(?:public\/)?(?:code\/)?artifacts?\/[\w/-]+/g) ?? [])) out.push({ kind: 'link', name: m.replace('https://', ''), text: m })
  return out
}
