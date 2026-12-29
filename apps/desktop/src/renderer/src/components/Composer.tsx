import { optimize, MODES, type Mode, type Optimized, type Route } from '@nexus/core'
import { ArrowUp, FileText, Paperclip, Sparkle, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Attachment } from '../../../shared/api.ts'
import { useT, type Key } from '../i18n.ts'
import { api, fail, save, send, setDraft, useDraft, useNexus } from '../store.ts'
import { WorkFolder } from './WorkFolder.tsx'
import { Select } from './Pop.tsx'
import { Button, Icon } from './ui.tsx'

const base64 = (b: ArrayBuffer) => new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.readAsDataURL(new Blob([b])) })
async function read(f: File): Promise<Attachment> {
  if (/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { if (f.size > 5_000_000) throw new Error('file-too-large'); return { name: f.name, kind: 'image', mime: f.type, data: await base64(await f.arrayBuffer()) } }
  if (f.size > 400_000) throw new Error('file-too-large')
  try { const data = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()); if (data.includes('\0')) throw 0; return { name: f.name, kind: 'text', mime: f.type || 'text/plain', data } } catch { throw new Error('unreadable-file') }
}
export async function addFiles(files: Iterable<File>, current: Attachment[]) { try { setDraft({ attachments: [...current, ...await Promise.all([...files].map(read))].slice(0, 20) }) } catch (e) { fail(e) } }

export function Composer({ busy }: { busy: boolean }) {
  const t = useT(), d = useDraft(), { models, pickedModel, active, settings } = useNexus(), { mode, engine } = settings.promptOp
  const box = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null)
  const [route, setRoute] = useState<Route | null>(null), [report, setReport] = useState<Pick<Optimized, 'changes' | 'ambiguities' | 'tokensBefore' | 'tokensAfter'> | null>(null), [showOriginal, setShow] = useState(false), [working, setWorking] = useState(false)
  const hasImages = d.attachments.some(a => a.kind === 'image'), full = !!d.text.trim() || d.attachments.length > 0

  useEffect(() => { const el = box.current!; el.style.height = '0'; el.style.height = `${Math.min(el.scrollHeight, innerHeight * 0.4)}px` }, [d.text])
  useEffect(() => { box.current?.focus(); setReport(null); setShow(false) }, [active])
  useEffect(() => { if (!d.text) { setReport(null); setShow(false) } }, [d.text])
  useEffect(() => { let on = true; const id = setTimeout(() => { api.previewRoute(d.text, pickedModel, hasImages).then(r => { if (on) setRoute(r) }, () => {}) }, 180); return () => { on = false; clearTimeout(id) } }, [d.text, pickedModel, hasImages, models, settings.router])

  const improve = async (m: Mode) => {
    const source = d.original ?? d.text; if (!source.trim() || working) return // always from the original, so styles can be compared
    if (m !== mode) void save({ promptOp: { ...settings.promptOp, mode: m } })
    setWorking(true)
    try {
      const local = optimize(source, { mode: m, engine: engine === 'ollama' ? 'rules' : engine }), text = engine === 'ollama' ? await api.optimizeLocally(source, m) : local.text
      setDraft({ text, original: source }, active ?? ''); setReport(engine === 'ollama' ? { changes: [], ambiguities: local.ambiguities, tokensBefore: Math.ceil(source.length / 4), tokensAfter: Math.ceil(text.length / 4) } : local)
    } catch (e) { fail(e) } finally { setWorking(false); box.current?.focus() }
  }
  const changed = d.original !== null && d.original.trim() !== d.text.trim()
  return <div className="mx-auto w-full max-w-(--chat-width) px-4 pb-5">
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
      <div data-perch="2" className="flex items-center see rounded-ctl border border-line bg-surface">
        <button type="button" title={t('optimize')} disabled={!d.text.trim() || working} onClick={() => improve(mode)} className="flex items-center gap-2 px-3 py-1.5 text-[0.93rem] font-medium transition-colors enabled:hover:text-glow"><Sparkle size={15} className="text-accent" />{working ? t('optimizing') : 'Prompt OP'}</button>
        <Select label={t('mode')} value={mode} onChange={v => { const m = v as Mode; if (d.original !== null) void improve(m); else void save({ promptOp: { ...settings.promptOp, mode: m } }) }} className="border-l border-line py-1.5 pr-2 pl-2.5 text-[0.9rem] text-muted hover:text-text" options={MODES.map(m => ({ id: m, name: t(m), note: t(`${m}Note` as Key) }))} />
      </div>
      <WorkFolder disabled={busy} />
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5 text-[0.9rem] text-muted">
        <span className={`truncate ${route && !pickedModel && full ? 'see rounded-ctl bg-surface px-2.5 py-1' : ''}`} aria-live="polite">{route && !pickedModel && full && `${t(`t.${route.classification.task}` as Key)}: ${route.model.name}, ${t(`r.${route.reasons[0]}` as Key)}`}</span>
        <span data-perch="3" className="see flex min-w-0 max-w-52 rounded-ctl border border-line bg-surface"><Select label={t('model')} align="end" value={pickedModel ?? ''} onChange={v => useNexus.setState({ pickedModel: v || null })} className="min-w-0 px-2.5 py-1.5 text-text" options={[{ id: '', name: settings.router.enabled ? t('auto') : route?.model.name ?? t('auto'), note: settings.router.enabled ? t('autoNote') : undefined }, ...models.filter(m => !settings.router.blocked.includes(m.id)).map(m => ({ id: m.id, name: m.name, note: m.local ? t('onThisPC') : `${t('quality')} ${m.quality}/5, ${t('speed').toLowerCase()} ${m.speed}/5` }))]} /></span>
      </div>
    </div>
    {d.original !== null && report && <div data-perch="4" className="rise frame mb-2 px-4 py-2.5 text-[0.9rem]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className="font-medium">{t(changed ? 'optimized' : 'unchanged')}</span>
        {changed && <span className="text-muted">{[...report.changes.map(c => `${t(`c.${c.id}` as Key)} (${c.count})`), `${report.tokensBefore} → ${report.tokensAfter} ${t('tokens')}`].join(', ')}</span>}
        {changed && <span className="ml-auto flex"><Button kind="quiet" onClick={() => setShow(!showOriginal)}>{t(showOriginal ? 'hideOriginal' : 'seeOriginal')}</Button><Button kind="quiet" onClick={() => { setDraft({ text: d.original!, original: null }); setReport(null); setShow(false) }}>{t('restore')}</Button></span>}</div>
      {report.ambiguities.length > 0 && <ul className="mt-1 flex flex-wrap gap-x-4 text-muted">{report.ambiguities.map((a, i) => <li key={i}>{t(`a.${a.id}` as Key)}{a.excerpt && <span className="text-glow"> {a.excerpt}</span>}</li>)}</ul>}
      {showOriginal && <p className="mt-2 max-h-40 overflow-y-auto border-t border-line pt-2 whitespace-pre-wrap text-muted select-text">{d.original}</p>}
    </div>}
    <div data-perch="1" className={`composer ${working ? 'working' : ''} rounded-card border border-line bg-surface transition-[border-color,box-shadow] duration-300 focus-within:border-accent/60`}>
      {d.attachments.length > 0 && <ul className="flex flex-wrap gap-2 px-3 pt-3">{d.attachments.map((a, i) => <li key={i} className="flex items-center gap-2 rounded-ctl border border-line py-1 pr-1 pl-2 text-[0.9rem]">{a.kind === 'image' ? <img alt="" src={`data:${a.mime};base64,${a.data}`} className="size-7 rounded object-cover" /> : <FileText size={15} className="text-muted" />}<span className="max-w-44 truncate">{a.name}</span><Icon label={`${t('detach')} ${a.name}`} className="size-6!" onClick={() => setDraft({ attachments: d.attachments.filter((_, j) => j !== i) })}><X size={13} /></Icon></li>)}</ul>}
      <div className="flex items-end gap-2 p-2">
        <Icon label={t('attach')} className="size-9!" onClick={() => file.current!.click()}><Paperclip size={18} /></Icon><input ref={file} type="file" multiple hidden onChange={e => { void addFiles([...e.target.files!], d.attachments); e.target.value = '' }} />
        <textarea ref={box} rows={1} aria-label={t('write')} placeholder={t('write')} value={d.text} onChange={e => setDraft({ text: e.target.value })}
          onPaste={e => { if (e.clipboardData.files.length) { e.preventDefault(); void addFiles([...e.clipboardData.files], d.attachments) } }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) void send() } }} className="max-h-[40vh] min-h-9 flex-1 resize-none bg-transparent py-1.5 leading-6 select-text" />
        {busy ? <button type="button" aria-label={t('stop')} title={t('stop')} onClick={() => api.stop(active!)} className="pop-in grid size-9 shrink-0 place-items-center rounded-full border border-accent text-accent"><Square size={13} fill="currentColor" /></button>
          : <button type="button" aria-label={t('send')} title={t('send')} disabled={!full} onClick={send} className="send grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition-colors enabled:hover:bg-glow"><ArrowUp size={18} strokeWidth={2.4} /></button>}
      </div>
    </div>
  </div>
}
