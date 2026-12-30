import { describe, expect, it } from 'vitest'
import { lost, optimize, parseAsk, parseSplit, withTasks, personText, recent, settle, TitleFilter, titleFrom } from '../src/index.ts'

describe('titles', () => {
  it('names a conversation after what the person wrote, not what a program added', () => {
    expect(titleFrom('<system-reminder> The user started this session… </system-reminder>\nsalut tu peux me faire un logo ?')).toBe('Faire un logo ?')
    expect(titleFrom('<pasted_content id="b93c"> NOVA — MASTER PROJECT PROMPT\nCréation d’un bureau</pasted_content>')).toBe('NOVA — MASTER PROJECT PROMPT')
    expect(titleFrom('# PROJET : Soleil\n## Cahier des charges')).toBe('PROJET : Soleil')
    expect(titleFrom('## Objectif\nÉcris un article sur SQLite.')).toBe('Écris un article sur SQLite')
    expect(titleFrom('salut')).toBe('Salut'); expect(titleFrom('<system-reminder>only this</system-reminder>')).toBe('')
    const long = titleFrom('explique moi comment fonctionne la compilation de Rust sous Windows avec tous les détails'); expect(long.length).toBeLessThanOrEqual(53); expect(long).toMatch(/^Explique moi .*…$/)
  })
  it('keeps commands readable and drops machine messages', () => {
    expect(personText('<command-message>caveman</command-message>\n<command-name>/caveman</command-name>\n<command-args>fais un site</command-args>')).toBe('/caveman\n fais un site')
    for (const t of ['Tool loaded.', '[Request interrupted by user]', 'This session is being continued from a previous conversation that ran out']) expect(personText(t)).toBe('')
  })
  it('takes the title out of a stream, however it is cut', () => {
    for (const n of [1, 3, 7, 200]) {
      const f = new TitleFilter(), all = '<title>Carte des étoiles.</title>\n\nVoici la carte.'; let out = ''
      for (let i = 0; i < all.length; i += n) out += f.push(all.slice(i, i + n)); out += f.end()
      expect([out, f.title]).toEqual(['Voici la carte.', 'Carte des étoiles'])
    }
    const g = new TitleFilter(); expect(g.push('<ti') + g.push('me> is fine') + g.end()).toBe('<time> is fine'); const h = new TitleFilter(); expect(h.push('Hi') + h.end()).toBe('Hi')
  })
})
describe('questions', () => {
  it('reads the block at the end of an answer', () => {
    const r = parseAsk('Je précise.\n\n```ask\n{"questions":[{"question":"Quel style ?","options":["Sobre",{"label":"Fou"},"Sobre"]}]}\n```')
    expect(r).toEqual({ text: 'Je précise.', asking: false, questions: [{ question: 'Quel style ?', options: ['Sobre', 'Fou'], multi: false }] })
  })
  it('hides a block still being written and shows a broken one', () => {
    expect(parseAsk('Hi\n```ask\n{"quest')).toEqual({ text: 'Hi', questions: [], asking: true })
    expect(parseAsk('Hi\n```ask\nnope\n```').text).toContain('nope'); expect(parseAsk('no block').questions).toEqual([])
  })
})
describe('tasks handed over', () => {
  const block = '```split\n{"tasks":[{"title":"Crêpes","prompt":"Donne une recette de crêpes"},{"prompt":""},{"prompt":"Va"}]}\n```'
  it('takes them out of the answer', () => {
    expect(parseSplit(`Fait.\n\n${block}`)).toEqual({ text: 'Fait.', tasks: [{ title: 'Crêpes', prompt: 'Donne une recette de crêpes' }, { title: 'Va', prompt: 'Va' }] })
    expect(parseSplit(`Fait.\n\n${block}\n\n\`\`\`ask\n{}\n\`\`\``).text).toMatch(/^Fait\.\n\n```ask/)
  })
  it('hides a block still being written and shows a broken one', () => { for (const t of ['Hi\n```split', 'Hi\n```split\n{"ta']) expect(parseSplit(t)).toEqual({ text: 'Hi', tasks: [] }); expect(parseSplit('Hi\n```split\nnope\n```').text).toContain('nope') })
  it('remembers where each one went', () => { const { tasks } = parseSplit(block); expect(parseSplit(withTasks(`a\n${block}`, [{ ...tasks[0]!, id: 'x$&' }]))).toEqual({ text: 'a', tasks: [{ ...tasks[0], id: 'x$&' }] }) })
})
describe('rewriting', () => {
  it('puts back exact things a rewrite dropped', () => {
    const src = 'met la couleur #A34DFF et 12 images, lien https://x.dev/a et "C:\\Users\\T\\a b.zip"'
    expect(lost(src, src)).toEqual([]); const t = settle(src, '```\nMets la couleur #a34dff.\n```', true)
    expect(t).toMatch(/^Mets la couleur #a34dff\.\n\nÀ garder tel quel: /); for (const x of ['12', 'https://x.dev/a', 'a b.zip']) expect(t).toContain(x)
  })
  it('keeps only the prompt, whatever the model says around it', () => { expect(settle('fais un logo', 'Here it is:\n<prompt>\nFais un logo.\n</prompt>\nDone', true)).toBe('Fais un logo.') })
  it('spells out chat French, never inside code or quotes', () => {
    const r = optimize('jsp pk ça marche pas, garde `pk` et "jsp"', { mode: 'short', engine: 'rules' }).text
    expect(r).toBe('Je ne sais pas pourquoi ça marche pas, garde `pk` et "jsp"')
  })
  it('keeps the last exchange even when it is huge', () => { expect(recent([{ text: 'old' }, { text: 'question' }, { text: 'x'.repeat(99) }], 10).map(t => t.text.length)).toEqual([8, 99]) })
  it('keeps the end of a long conversation', () => { expect(recent([{ text: 'aaaa' }, { text: 'bb' }, { text: 'cc' }], 5).map(t => t.text)).toEqual(['bb', 'cc']) })
})
