import { parseSplit, type Task } from '@nexus/core'
import { ArrowUpRight, Check, ChevronRight, Circle, CircleDot, ExternalLink, Split } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Message, Trace } from '../../../shared/api.ts'
import { useT, type Key } from '../i18n.ts'
import { api, attempt, open, useNexus } from '../store.ts'
import { Button } from './ui.tsx'

const STEP: Record<string, Key> = { Bash: 'st.run', PowerShell: 'st.run', WebSearch: 'st.search', WebFetch: 'st.fetch', Read: 'st.read', Glob: 'st.look', Grep: 'st.look', Write: 'st.write', Edit: 'st.edit', Skill: 'st.skill', Agent: 'st.agent', Task: 'st.agent', 'nexus: browser_open': 'st.open', 'nexus: browser_read': 'st.page', 'nexus: browser_act': 'st.act', 'nexus: browser_picture': 'st.picture', 'nexus: remember': 'st.note' }
export const stepOf = (tool: string): Key | undefined => STEP[tool] ?? (/emerald_retiens$/.test(tool) ? 'st.note' : /: emerald_/.test(tool) ? 'st.recall' : undefined)
/** What Claude thought and did before it answered: one line, the rest a click away. */
export function Work({ trace, live }: { trace: Trace | null; live: boolean }) {
  const t = useT(), steps = trace?.steps ?? [], thought = trace?.thought, say = (s: { tool: string; what: string }) => { const k = stepOf(s.tool); return `${k ? t(k) : s.tool}${s.what ? `: ${s.what}` : ''}` }
  if (!live && !steps.length && !thought) return null
  const line = live ? steps.length ? say(steps.at(-1)!) : t('thinking') : [thought && t('thought'), steps.length && `${steps.length} ${t(steps.length > 1 ? 'actions' : 'action')}`].filter(Boolean).join(', ')
  if (!steps.length && !thought) return <p className="mb-2 text-[0.93rem] text-muted">{line}…</p>
  return <details className="work mb-3 text-[0.93rem]"><summary className="flex w-fit max-w-full cursor-pointer items-center gap-1.5 text-muted transition-colors hover:text-text"><ChevronRight size={15} className="shrink-0" /><span className="truncate" aria-live="polite">{line}{live && '…'}</span></summary>
    <div className="mt-2 ml-1.5 border-l border-line pl-4 text-muted">{thought && <p className="max-h-72 overflow-y-auto whitespace-pre-wrap select-text">{thought.trim()}</p>}{steps.length > 0 && <ul className={thought ? 'mt-2' : ''}>{steps.map((s, i) => <li key={i} className="py-0.5 wrap-anywhere">{say(s)}</li>)}</ul>}</div></details>
}

/** The steps Claude set itself, and what still runs once it has answered. */
export function Plan({ trace, live }: { trace: Trace | null; live: boolean }) {
  const t = useT(), plan = trace?.plan ?? [], jobs = live ? trace?.jobs ?? [] : []; if (!plan.length && !jobs.length) return null
  return <div className="mb-3 text-[0.95rem]">
    {plan.length > 0 && <ol aria-label={t('planTitle')} className="space-y-1">{plan.map((s, i) => { const I = s.state === 'done' ? Check : s.state === 'doing' ? CircleDot : Circle; return <li key={i} aria-current={s.state === 'doing' ? 'step' : undefined} className={`flex items-start gap-2.5 ${s.state === 'doing' ? '' : 'text-muted'}`}><I size={16} aria-hidden className={`mt-1 shrink-0 ${s.state === 'done' ? 'text-glow' : s.state === 'doing' ? 'text-accent' : ''}`} /><span className="wrap-anywhere">{s.text}<span className="sr-only">, {t(`s.${s.state}`)}</span></span></li> })}</ol>}
    {jobs.length > 0 && <p role="status" className="mt-2 text-muted">{t('jobs')} <span className="wrap-anywhere">{jobs.join(', ')}</span></p>}</div>
}

/** Tasks that got a conversation of their own. */
export function SplitCard({ m, tasks }: { m: Message; tasks: Task[] }) {
  const t = useT(), chats = useNexus(s => s.conversations), [busy, setBusy] = useState<number | null>(null)
  const start = async (i: number) => { setBusy(i); await attempt(api.splitOff(m.id, i)); setBusy(null) }
  return <div role="group" aria-label={t('splitTitle')} className="mt-3 rounded-card border border-secondary/45 bg-secondary/6 px-4 py-3">
    <p className="mb-1.5 flex items-center gap-2 text-[0.93rem] text-muted"><Split size={15} className="text-secondary" />{t(tasks.every(x => x.id) ? 'splitDone' : 'splitTitle')}</p>
    <ul>{tasks.map((x, i) => { const c = chats.find(y => y.id === x.id); return <li key={i} className="flex items-center gap-3 py-1"><span className="min-w-0 flex-1 truncate" title={x.prompt}>{c?.title ?? x.title}</span>
      {c ? <Button onClick={() => open(c.id)}>{t('open')}<ArrowUpRight size={15} /></Button> : x.id ? <span className="text-[0.9rem] text-muted">{t('splitGone')}</span> : <Button disabled={busy !== null} onClick={() => start(i)}>{t(busy === i ? 'opening' : 'splitOpen')}</Button>}</li> })}</ul></div>
}
/** An answer as it is shown and copied: without the blocks meant for NEXUS. */
export const shownText = (text: string) => parseSplit(text).text

/** A page Claude made, running in a closed frame. */
export function Preview() {
  const page = useNexus(s => s.preview); return page ? <Frame key={page.html} {...page} /> : null
}
function Frame({ html, name }: { html: string; name: string }) {
  const t = useT(), box = useRef<HTMLDialogElement>(null), [url, setUrl] = useState<string | null>(null), close = () => useNexus.setState({ preview: null })
  useLayoutEffect(() => { const d = box.current!; d.showModal(); void attempt(api.previewPage(html)).then(u => { if (u) setUrl(u) }); return () => d.close() }, []) // eslint-disable-line
  return <dialog ref={box} aria-label={`${t('previewIt')} ${name}`} onCancel={e => { e.preventDefault(); close() }} onPointerDown={e => { if (e.target === e.currentTarget) close() }} className="palette preview p-0"><div className="flex h-full flex-col">
    <header className="flex items-center gap-2 border-b border-line py-2 pr-2 pl-4"><h2 className="min-w-0 flex-1 truncate font-medium">{name}</h2><span className="text-[0.88rem] text-muted max-[760px]:hidden">{t('previewNote')}</span><Button onClick={() => attempt(api.openPage(html))}><ExternalLink size={15} />{t('inBrowser')}</Button><Button autoFocus onClick={close}>{t('close')}</Button></header>
    {url && <iframe title={name} src={url} sandbox="allow-scripts" className="min-h-0 w-full flex-1 border-0 bg-white" />}</div></dialog>
}
