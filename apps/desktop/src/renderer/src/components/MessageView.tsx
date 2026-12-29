import { Check, Copy, FileText, RotateCcw } from 'lucide-react'
import { memo, useRef, useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type { Message } from '../../../shared/api.ts'
import { explain, useT } from '../i18n.ts'
import { api, attempt, useNexus } from '../store.ts'
import { Icon, Mark } from './ui.tsx'

export function CopyButton({ text }: { text: () => string }) {
  const [done, setDone] = useState(false), t = useT()
  return <Icon label={t(done ? 'copied' : 'copy')} onClick={async () => { await navigator.clipboard.writeText(text()); setDone(true); setTimeout(() => setDone(false), 1500) }}>{done ? <Check size={15} className="text-glow" /> : <Copy size={15} />}</Icon>
}
function Code({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null), lang = /language-([\w+#-]+)/.exec((children as { props?: { className?: string } })?.props?.className ?? '')?.[1]
  return <div className="overflow-hidden rounded-card border border-line bg-panel/60"><div className="flex h-9 items-center justify-between border-b border-line pr-1 pl-4 text-[0.86rem] text-muted"><span>{lang ?? 'text'}</span><CopyButton text={() => ref.current!.textContent!.trimEnd()} /></div><pre ref={ref} className="overflow-x-auto p-4 text-[0.88rem] leading-relaxed">{children}</pre></div>
}
const Text = memo(({ text }: { text: string }) => <div className="md"><Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{
  pre: Code, a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  img: ({ src, alt }) => <a href={String(src)} target="_blank" rel="noreferrer">{alt || String(src)}</a> // a picture from the web would tell its server that you read this
}}>{text}</Markdown></div>)

export function MessageView({ m, last }: { m: Message; last: boolean }) {
  const t = useT(), lang = useNexus(s => s.settings.language), picked = useNexus(s => s.pickedModel), model = useNexus(s => s.models.find(x => x.id === m.model)?.name ?? m.model?.split('/').slice(1).join('/'))
  if (m.role === 'user') return <div className="rise flex flex-col items-end gap-2">
    {m.attachments.length > 0 && <div className="flex flex-wrap justify-end gap-2">{m.attachments.map((a, i) => a.kind === 'image' ? <img key={i} alt={a.name} src={`data:${a.mime};base64,${a.data}`} className="max-h-52 rounded-card border border-line" /> : <span key={i} className="flex items-center gap-2 rounded-ctl border border-line px-3 py-1.5 text-[0.9rem]"><FileText size={15} className="text-muted" />{a.name}</span>)}</div>}
    {m.text && <div data-perch="6" className="said sent max-w-[85%] rounded-card px-4 py-2.5 wrap-anywhere whitespace-pre-wrap select-text">{m.text}</div>}
  </div>
  const e = m.error ? explain(lang, m.error) : null
  return <article data-perch="7" className={`group rise frame px-5 py-4 ${m.status === 'streaming' ? 'orbiting' : ''}`}>
    <div className="mb-2 flex items-center gap-2.5 text-[0.9rem] text-muted"><Mark size={22} thinking={m.status === 'streaming'} />{model}{m.status === 'stopped' && <span>{t('stopped')}</span>}</div>
    <Text text={m.text} />
    {e && <div role="alert" className="mt-2 rounded-card border border-accent/40 bg-accent/8 px-4 py-3">{e.text}{e.detail && <pre className="mt-1.5 text-[0.86rem] whitespace-pre-wrap text-muted select-text">{e.detail}</pre>}</div>}
    {m.status !== 'streaming' && <div className={`mt-1.5 -ml-2 flex transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${last ? '' : 'opacity-0'}`}>{m.text && <CopyButton text={() => m.text} />}{last && <Icon label={t('again')} onClick={() => attempt(api.retry(m.conversationId, picked))}><RotateCcw size={15} /></Icon>}</div>}
  </article>
}
