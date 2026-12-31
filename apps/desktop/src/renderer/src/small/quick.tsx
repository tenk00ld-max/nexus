import { ArrowUp, ArrowUpRight, Monitor, Plus, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { parseAsk, parseSplit } from '@nexus/core'
import type { Attachment } from '../../../shared/api.ts'
import type { Shot, SmallRemote } from '../../../shared/small.ts'
import { Text } from '../components/MessageView.tsx'
import { Mic } from '../components/Mic.tsx'
import { Button, Icon, Mark } from '../components/ui.tsx'
import { Work } from '../components/Work.tsx'
import { explain, useT } from '../i18n.ts'
import { attempt, fail, useNexus } from '../store.ts'
import { applyTheme } from '../theme-dom.ts'
import '../style.css'

declare global { interface Window { small: SmallRemote } }
const small = window.small, { setState: set, getState: get } = useNexus
const reset = () => set({ active: null, messages: [], asks: [], notice: null })
/** One question from anywhere. The conversation is an ordinary one: it is in NEXUS too. */
function Quick() {
  const t = useT(), { messages, active, asks, notice, settings } = useNexus(), [text, setText] = useState(''), [shot, setShot] = useState<Attachment | null>(null), [busy, setBusy] = useState(false), spoken = useRef(false), box = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), end = useRef<HTMLDivElement>(null)
  const live = messages.at(-1)?.status === 'streaming'
  useEffect(() => { const o = new ResizeObserver(() => void small.size(box.current!.offsetHeight + 28)); o.observe(box.current!); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') void small.hide(); if (e.ctrlKey && e.key === 'd') { e.preventDefault(); dispatchEvent(new Event('nexus:dictate')) } }, front = () => field.current?.focus(); addEventListener('keydown', key); addEventListener('focus', front); front(); return () => { o.disconnect(); removeEventListener('keydown', key); removeEventListener('focus', front) } }, [])
  useEffect(() => { const f = field.current!; f.style.height = 'auto'; f.style.height = `${Math.min(150, f.scrollHeight)}px` }, [text])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages])
  const go = async () => {
    const words = text.trim(); if (!words && !shot || busy) return; setBusy(true); set({ notice: null })
    try { const { conversationId } = await small.send({ conversationId: active, text: words, attachments: shot ? [shot] : [], spoken: spoken.current }); setText(''); setShot(null); spoken.current = false; set({ active: conversationId }); set({ messages: await small.messages(conversationId) }) } catch (e) { fail(e) } setBusy(false)
  }
  const e = notice ? explain(settings.language, notice) : null
  return <div className="p-3.5"><div ref={box} className="quick">
    {messages.length > 0 && <div className="max-h-[27rem] overflow-y-auto px-5 pt-4 pb-1" aria-live="polite">{messages.map(m => { if (m.role === 'user') return <p key={m.id} className="mt-3 mb-2 ml-auto w-fit max-w-[85%] rounded-card bg-surface px-3 py-1.5 wrap-anywhere whitespace-pre-wrap select-text first:mt-0">{m.text || t('quickPicture')}</p>; const said = parseAsk(parseSplit(m.text).text), x = m.error ? explain(settings.language, m.error) : null
      return <div key={m.id}>{m.status === 'streaming' && !m.text && <Work trace={m.trace ?? null} live />}<Text text={said.text} />{said.questions.length > 0 && m.status !== 'streaming' && <ul className="mt-2 list-disc pl-5">{said.questions.map((q, i) => <li key={i}>{q.question}</li>)}</ul>}{x && <p role="alert" className="mt-2 text-glow">{x.text}</p>}</div> })}<div ref={end} className="h-2" /></div>}
    {asks.length > 0 && <div className="flex items-center gap-3 border-t border-line px-5 py-2.5"><span className="flex-1">{t('quickWaits')}</span><Button kind="main" onClick={() => small.open(active)}>{t('acSee')}</Button></div>}
    {e && <p role="alert" className="border-t border-line px-5 py-2.5 text-glow">{e.text}</p>}
    {shot && <div className="flex items-center gap-2 px-5 pt-3"><img alt={t('quickPicture')} src={`data:${shot.mime};base64,${shot.data}`} className="h-14 rounded-ctl border border-line" /><Icon label={t('remove')} onClick={() => setShot(null)}><X size={14} /></Icon></div>}
    <div className={`flex items-end gap-2 py-2.5 pr-2.5 pl-4 ${messages.length ? 'border-t border-line' : ''}`}><span className="drag grid h-9 place-items-center"><Mark size={24} thinking={live} /></span>
      <textarea ref={field} rows={1} aria-label={t('quickAsk')} placeholder={t('quickAsk')} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go() } }} className="min-w-0 flex-1 resize-none bg-transparent px-1 py-1.5 text-[1.08rem] leading-normal select-text" />
      <Icon label={t('quickPicture')} className="size-9!" onClick={async () => { const p = await attempt(small.picture()); if (p) setShot(p); field.current?.focus() }}><Monitor size={18} /></Icon>
      <Mic write={small.transcribe} put={x => { spoken.current = true; setText(was => `${was}${was && !/\s$/.test(was) ? ' ' : ''}${x}`) }} />
      {active && <><Icon label={t('quickNew')} className="size-9!" onClick={() => { reset(); field.current?.focus() }}><Plus size={18} /></Icon><Icon label={t('quickOpen')} className="size-9!" onClick={() => small.open(active)}><ArrowUpRight size={18} /></Icon></>}
      {live && !text.trim() ? <button type="button" aria-label={t('stop')} title={t('stop')} onClick={() => small.stop(active!)} className="press grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent"><Square size={13} fill="currentColor" /></button> : <button type="button" aria-label={t('send')} title={t('send')} disabled={!text.trim() && !shot || busy} onClick={go} className="send grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent"><ArrowUp size={18} /></button>}</div>
  </div></div>
}
const take = (s: Shot) => { set({ settings: s.settings }); applyTheme(s.settings.theme, s.settings.language); if (s.fresh) reset() }
small.onOpen(take); void small.ready().then(s => { take(s as Shot); createRoot(document.getElementById('root')!).render(<Quick />) })
