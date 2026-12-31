import { Check, Copy, FileText, GitBranch, Pencil, Play, RotateCcw } from 'lucide-react'
import { parseAsk, parseSplit } from '@nexus/core'
import { memo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type { Message } from '../../../shared/api.ts'
import { explain, useT } from '../i18n.ts'
import { api, attempt, open, useNexus } from '../store.ts'
import { AskCard } from './AskCard.tsx'
import { Button, Icon, Mark } from './ui.tsx'
import { Plan, SplitCard, Work } from './Work.tsx'

export function CopyButton({ text }: { text: () => string }) {
  const [done, setDone] = useState(false), t = useT()
  return <Icon label={t(done ? 'copied' : 'copy')} onClick={async () => { await navigator.clipboard.writeText(text()); setDone(true); setTimeout(() => setDone(false), 1500) }}>{done ? <Check size={15} className="text-glow" /> : <Copy size={15} />}</Icon>
}
function Code({ children }: { children?: ReactNode }) {
  const t = useT(), ref = useRef<HTMLPreElement>(null), lang = /language-([\w+#-]+)/.exec((children as { props?: { className?: string } })?.props?.className ?? '')?.[1]
  return <div className="overflow-hidden rounded-card border border-line bg-panel/60"><div className="flex h-9 items-center justify-between border-b border-line pr-1 pl-4 text-[0.86rem] text-muted"><span className="flex-1">{lang ?? 'text'}</span>{lang === 'html' && <Icon label={t('previewIt')} onClick={() => useNexus.setState({ preview: { html: ref.current!.textContent!, name: /<title>([^<]{1,60})/i.exec(ref.current!.textContent!)?.[1] ?? 'HTML' } })}><Play size={15} /></Icon>}<CopyButton text={() => ref.current!.textContent!.trimEnd()} /></div><pre ref={ref} className="overflow-x-auto p-4 text-[0.88rem] leading-relaxed">{children}</pre></div>
}
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
/** A colour code with its colour beside it. */
const Swatch = ({ x }: { x: string }) => <span className="whitespace-nowrap"><span aria-hidden className="mr-1 inline-block size-[0.8em] rounded-full border border-line align-[-0.06em]" style={{ background: x }} />{x}</span>
const withColours = (text: string) => text.split(/(#[0-9a-f]{6}\b)/gi).map((x, i) => i % 2 ? <Swatch key={i} x={x} /> : x)
export const Text = memo(({ text }: { text: string }) => <div className="md"><Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{
  pre: Code, code: ({ children, className }) => <code className={className}>{!className && typeof children === 'string' && HEX.test(children) ? <Swatch x={children} /> : children}</code>, a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  img: ({ src, alt }) => <a href={String(src)} target="_blank" rel="noreferrer">{alt || String(src)}</a> // a picture from the web would tell its server that you read this
}}>{text}</Markdown></div>)

/** What the person wrote, with the ways to take it back up. */
function Mine({ m }: { m: Message }) {
  const t = useT(), temporary = useNexus(s => s.temporary), busy = useNexus(s => s.messages.at(-1)?.status === 'streaming'), followed = useNexus(s => s.messages.some(x => x.role === 'user' && x.seq > m.seq)), picked = useNexus(s => s.pickedModel), [text, setText] = useState<string | null>(null), [sending, setSending] = useState(false)
  const again = async () => {
    const words = text?.trim(); if (!words || sending) return; setSending(true)
    const r = await attempt(api.editMessage(m.id, words, picked)); setSending(false); if (!r) return; setText(null)
    if (r.conversationId !== m.conversationId) { useNexus.setState({ conversations: await api.conversations() }); void open(r.conversationId, useNexus.getState().projectId, temporary) }
  }
  const key = (e: KeyboardEvent) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') setText(null); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void again() } }
  return <div className="rise group flex flex-col items-end gap-2">
    {m.attachments.length > 0 && <div className="flex flex-wrap justify-end gap-2">{m.attachments.map((a, i) => a.kind === 'image' ? <img key={i} alt={a.name} src={`data:${a.mime};base64,${a.data}`} className="max-h-52 rounded-card border border-line" /> : <span key={i} className="flex items-center gap-2 rounded-ctl border border-line px-3 py-1.5 text-[0.9rem]"><FileText size={15} className="text-muted" />{a.name}</span>)}</div>}
    {text !== null ? <div className="frame w-full p-3"><textarea autoFocus aria-label={t('editMessage')} rows={Math.min(12, text.split('\n').length + 1)} value={text} onChange={e => setText(e.target.value)} onKeyDown={key} onFocus={e => e.target.setSelectionRange(text.length, text.length)} className="field resize-none select-text" /><div className="mt-2 flex items-center justify-end gap-2"><span className="mr-auto text-[0.88rem] text-muted">{t(followed && !temporary ? 'editNote' : 'editReplaces')}</span><Button kind="quiet" onClick={() => setText(null)}>{t('cancel')}</Button><Button kind="main" disabled={!text.trim() || sending} onClick={again}>{t('send')}</Button></div></div>
      : <>{m.text && <div data-perch="6" className="said sent max-w-[85%] rounded-card px-4 py-2.5 wrap-anywhere whitespace-pre-wrap select-text">{withColours(m.text)}</div>}
        {m.text && <div className="-mt-1 flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"><CopyButton text={() => m.text} /><Icon label={t('editMessage')} disabled={busy} onClick={() => setText(m.text)}><Pencil size={15} /></Icon></div>}</>}
  </div>
}
export function MessageView({ m, last }: { m: Message; last: boolean }) {
  const t = useT(), lang = useNexus(s => s.settings.language), picked = useNexus(s => s.pickedModel), temporary = useNexus(s => s.temporary), model = useNexus(s => s.models.find(x => x.id === m.model)?.name ?? m.model?.split('/').slice(1).join('/'))
  if (m.role === 'user') return <Mine m={m} />
  const { text: whole, tasks } = parseSplit(m.text), { text, questions, asking } = parseAsk(whole), live = m.status === 'streaming', spent = m.trace?.spent, n = (v: number) => v.toLocaleString(lang)
  const e = m.error ? explain(lang, m.error) : null
  return <article data-perch="7" className={`group rise frame px-5 py-4 ${m.status === 'streaming' ? 'orbiting' : ''}`}>
    <div className="mb-2 flex items-center gap-2.5 text-[0.9rem] text-muted"><Mark size={22} thinking={m.status === 'streaming'} />{model}{m.status === 'stopped' && <span>{t('stopped')}</span>}</div>
    <Work trace={m.trace ?? null} live={live && !text} />
    <Plan trace={m.trace ?? null} live={live} />
    <Text text={text} />
    {tasks.length > 0 && !live && <SplitCard m={m} tasks={tasks} />}
    {asking && m.status === 'streaming' && <p className="mt-2 text-muted">{t('preparing')}</p>}
    {questions.length > 0 && m.status !== 'streaming' && <AskCard questions={questions} live={last} />}
    {e && <div role="alert" className="mt-2 rounded-card border border-accent/40 bg-accent/8 px-4 py-3">{e.text}{e.detail && <pre className="mt-1.5 text-[0.86rem] whitespace-pre-wrap text-muted select-text">{e.detail}</pre>}</div>}
    {m.status !== 'streaming' && <div className={`mt-1.5 -ml-2 flex transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${last ? '' : 'opacity-0'}`}>{m.text && <CopyButton text={() => text || m.text} />}{last && <Icon label={t('again')} onClick={() => attempt(api.retry(m.conversationId, picked))}><RotateCcw size={15} /></Icon>}{!temporary && <Icon label={t('forkHere')} onClick={async () => { const c = await attempt(api.fork(m.id)); if (c) { useNexus.setState({ conversations: await api.conversations() }); void open(c.id) } }}><GitBranch size={15} /></Icon>}{spent && <span className="ml-2 self-center text-[0.82rem] text-muted" title={`${n(spent.read)} ${t('tokRead')}, ${n(spent.cached)} ${t('tokCached')}, ${n(spent.written)} ${t('tokWritten')}`}>{n(spent.read + spent.cached + spent.written)} tokens</span>}</div>}
  </article>
}
