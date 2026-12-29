import { describe, expect, it } from 'vitest'
import { optimize } from '../src/index.ts'

const run = (t: string, mode: 'short' | 'balanced' | 'detailed' = 'short', engine: 'rules' | 'templates' = 'rules') =>
  optimize(t, { mode, engine })

describe('Prompt OP', () => {
  it('removes greetings, politeness and request wrappers', () => {
    expect(run('Hello! Could you please write a poem about the sea? Thanks in advance!').text).toBe('Write a poem about the sea.')
    expect(run("Bonjour, est-ce que tu pourrais me faire un résumé de la Révolution française s'il te plaît ? Merci d'avance").text)
      .toBe('Faire un résumé de la Révolution française.')
  })
  it('turns a known French subjunctive into an instruction and leaves unknown ones alone', () => {
    expect(run('Je voudrais que tu crées un logo sobre.').text).toBe('Crée un logo sobre.')
    expect(run('Je voudrais que tu peignes un logo sobre.').text).toBe('Je voudrais que tu peignes un logo sobre.')
  })
  it('removes repeated sentences but not ones that differ by a number or a negation', () => {
    const r = run('Write a page about cats. Write a page about cats! Use 3 images on the page. Use 5 images on the page. Do not use images on the page.')
    expect(r.text.match(/about cats/g)).toHaveLength(1)
    expect(r.text).toContain('Use 3 images'); expect(r.text).toContain('Use 5 images'); expect(r.text).toContain('Do not use images')
    expect(r.changes.map(c => c.id)).toContain('duplicate')
  })
  it('keeps code, links and quotes byte for byte', () => {
    const code = '```js\nconst  a = "please   please"; // basically\n```'
    const src = `Could you please fix this:\n${code}\nSee https://x.dev/a?please=1&b=2. Keep the text "really,  basically ok" and \`actually  x\`.`
    for (const m of ['short', 'balanced', 'detailed'] as const) for (const e of ['rules', 'templates'] as const) {
      const { text } = run(src, m, e)
      for (const s of [code, 'https://x.dev/a?please=1&b=2', '"really,  basically ok"', '`actually  x`']) expect(text).toContain(s)
    }
  })
  it('keeps every number, constraint and proper noun', () => {
    const src = 'Je suis développeur chez Acme. Écris un article de 800 mots sur SQLite. Il ne doit pas parler de MySQL. Le ton doit être sobre. Présente les résultats dans un tableau.'
    for (const m of ['short', 'balanced', 'detailed'] as const) {
      const { text } = run(src, m)
      for (const s of ['Acme', '800 mots', 'SQLite', 'ne doit pas parler de MySQL', 'sobre', 'tableau']) expect(text).toContain(s)
    }
  })
  it('organises by section, in the language of the prompt', () => {
    const r = run('Je suis développeur chez Acme. Écris un article sur SQLite. Il ne doit pas parler de MySQL. Présente les résultats dans un tableau.', 'balanced')
    expect(r.language).toBe('fr')
    const at = ['Objectif', 'Contexte', 'Contraintes', 'Format attendu'].map(h => r.text.indexOf(h))
    expect(at.every(i => i >= 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at)
  })
  it('does not reorganise a prompt that is already structured', () => {
    const src = '# Goal\nWrite a CLI.\n\n# Rules\n- No network\n- No network\n- Under 200 lines\n  - counted without tests'
    const r = run(src, 'detailed')
    expect(r.text).toBe('# Goal\nWrite a CLI.\n\n# Rules\n- No network\n- Under 200 lines\n  - counted without tests')
  })
  it('adds constraints only with the template engine, and reports them', () => {
    const src = 'Write a function that parses dates in TypeScript.'
    expect(run(src, 'detailed', 'rules').changes.map(c => c.id)).not.toContain('constraints')
    const r = run(src, 'detailed', 'templates')
    expect(r.changes.map(c => c.id)).toContain('constraints'); expect(r.text).toMatch(/error|edge/i)
  })
  it('gives longer output as the mode grows', () => {
    const src = 'I run a bakery. Write a page about our bread. It must stay under 200 words. Answer as a list.'
    const n = (['short', 'balanced', 'detailed'] as const).map(m => run(src, m, 'templates').text.length)
    expect(n[0]).toBeLessThan(n[1]!); expect(n[1]).toBeLessThan(n[2]!)
  })
  it('flags vague words and contradictions', () => {
    const r = run('Make something better. Keep it short. Give a very detailed answer.')
    expect(r.ambiguities.map(a => a.id)).toEqual(expect.arrayContaining(['vague', 'length-conflict']))
  })
  it('never empties a prompt', () => {
    for (const t of ['Hello', 'please', 'Merci', 'ok', '???', 'Bonjour !']) expect(run(t).text).toBe(t)
    expect(run('  ').text).toBe('')
  })
  it('is stable when run twice', () => {
    const once = run('Could you please write a poem about the sea? It must rhyme. It must be sad. I am a sailor.', 'balanced', 'templates').text
    expect(run(once, 'balanced', 'templates').text).toBe(once)
  })
  it('handles a very long prompt quickly', () => {
    const t = Date.now(); run(Array.from({ length: 4000 }, (_, i) => `Item ${i} must be sorted by value ${i * 7}.`).join(' '), 'detailed', 'templates')
    expect(Date.now() - t).toBeLessThan(3000)
  })
})
