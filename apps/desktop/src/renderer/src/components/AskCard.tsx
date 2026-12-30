import type { Question } from '@nexus/core'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../i18n.ts'
import { say } from '../store.ts'
import { Button } from './ui.tsx'

/** Questions the AI asked before working. One click each, or an answer typed by hand. */
export function AskCard({ questions, live }: { questions: Question[]; live: boolean }) {
  const t = useT(), [picked, setPicked] = useState<string[][]>(() => questions.map(() => [])), [own, setOwn] = useState<string[]>(() => questions.map(() => '')), [sent, setSent] = useState(false)
  const answers = questions.map((_, i) => [...picked[i]!, own[i]!.trim()].filter(Boolean)), done = answers.filter(a => a.length).length, on = live && !sent
  const send = async (list = answers) => { if (!list.some(a => a.length)) return; setSent(true); if (!await say(questions.map((q, i) => `${q.question}\n→ ${list[i]!.join(', ') || t('youDecide')}`).join('\n\n'))) setSent(false) }
  const pick = (i: number, o: string) => {
    const q = questions[i]!, has = picked[i]!.includes(o), mine = has ? picked[i]!.filter(x => x !== o) : q.multi ? [...picked[i]!, o] : [o], next = picked.map((p, j) => j === i ? mine : p); setPicked(next)
    if (questions.length === 1 && !q.multi && !has) void send([[o]]) // a single choice needs no second click
  }
  if (!on) return <div className="mt-3 rounded-card border border-line px-4 py-3 text-muted">{questions.map((q, i) => <p key={i}>{q.question}</p>)}</div>
  return <div role="group" aria-label={t('asksYou')} className="ask mt-3 space-y-4 rounded-card border border-accent/45 bg-accent/6 px-4 py-4">
    {questions.map((q, i) => <fieldset key={i} className="rise" style={{ animationDelay: `${i * 90}ms` }}><legend className="mb-2 font-semibold">{q.question}{q.multi && <span className="ml-2 font-normal text-muted">{t('several')}</span>}</legend>
      <div className="flex flex-wrap gap-2">{q.options.map((o, j) => { const sel = picked[i]!.includes(o); return <button key={o} type="button" aria-pressed={sel} onClick={() => pick(i, o)} className={`press flex items-center gap-1.5 rounded-ctl border px-3 py-1.5 text-left transition-colors ${sel ? 'border-accent bg-accent text-on-accent' : `bg-surface hover:border-accent/70 ${j ? 'border-line' : 'border-accent/50'}`}`}>{sel && <Check size={14} />}{o}</button> })}</div>
      <input aria-label={`${t('otherAnswer')}: ${q.question}`} placeholder={t('otherAnswer')} value={own[i]} onChange={e => setOwn(own.map((x, j) => j === i ? e.target.value : x))} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} className="field mt-2" /></fieldset>)}
    <div className="flex items-center gap-3"><Button kind="main" disabled={!done} onClick={() => send()}>{t('answerIt')}</Button>{questions.length > 1 && <span className="text-[0.9rem] text-muted">{done}/{questions.length}</span>}<Button kind="quiet" onClick={() => { setSent(true); void say(t('decideAll')).then(ok => { if (!ok) setSent(false) }) }}>{t('youDecide')}</Button></div>
  </div>
}
