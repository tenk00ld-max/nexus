import { ASKS, CONCISE, optimize, MODES, type Mode, type Optimized, type Route } from '@nexus/core'
import { ArrowUp, Clock3, FileText, Globe, MessageCircleQuestion, Paperclip, Sparkle, Square, SquareTerminal, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Attachment } from '../../../shared/api.ts'
import { commandNamed, runFirst, runTyped, slashAt } from '../commands.ts'
import { useT, type Key } from '../i18n.ts'
import { api, fail, save, send, setDraft, useDraft, useNexus } from '../store.ts'
import { Mic } from './Mic.tsx'
import { ColorWheel } from './ColorWheel.tsx'
import { ModelMenu } from './ModelMenu.tsx'
import { Pop, Select } from './Pop.tsx'
import { SlashMenu } from './SlashMenu.tsx'
import { WorkFolder } from './WorkFolder.tsx'
import { Button, Icon } from './ui.tsx'

const base64 = (b: ArrayBuffer) => new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.readAsDataURL(new Blob([b])) })
async function read(f: File): Promise<Attachment> {
  if (/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { if (f.size > 5_000_000) throw new Error('file-too-large'); return { name: f.name, kind: 'image', mime: f.type, data: await base64(await f.arrayBuffer()) } }
  if (f.type === 'application/pdf') { if (f.size > 10_000_000) throw new Error('file-too-large'); return { name: f.name, kind: 'pdf', mime: f.type, data: await base64(await f.arrayBuffer()) } }
  if (f.size > 400_000) throw new Error('file-too-large')
  try { const data = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()); if (data.includes('\0')) throw 0; return { name: f.name, kind: 'text', mime: f.type || 'text/plain', data } } catch { throw new Error('unreadable-file') }
}
export async function addFiles(files: Iterable<File>, current: Attachment[]) { try { setDraft({ attachments: [...current, ...await Promise.all([...files].map(read))].slice(0, 20) }) } catch (e) { fail(e) } }

export function Composer({ busy }: { busy: boolean }) {
  const t = useT(), d = useDraft(), { models, pickedModel, active, projectId, settings, queued } = useNexus(), waiting = queued[active ?? ''] ?? [], { mode, engine } = settings.promptOp
  const box = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null)
  const [route, setRoute] = useState<Route | null>(null), [report, setReport] = useState<Pick<Optimized, 'changes' | 'ambiguities' | 'tokensBefore' | 'tokensAfter'> | null>(null), [showOriginal, setShow] = useState(false), [working, setWorking] = useState(false)
  const hasImages = d.attachments.some(a => a.kind === 'image'), hasPdf = d.attachments.some(a => a.kind === 'pdf'), full = !!d.text.trim() || d.attachments.length > 0

  useEffect(() => { const el = box.current!; el.style.height = '0'; el.style.height = `${Math.min(el.scrollHeight, innerHeight * 0.4)}px` }, [d.text])
  useEffect(() => { box.current?.focus(); setReport(null); setShow(false) }, [active])
  useEffect(() => { if (!d.text) { setReport(null); setShow(false) } }, [d.text])
  useEffect(() => { let on = true; const id = setTimeout(() => { api.previewRoute(d.text, pickedModel, hasImages, hasPdf).then(r => { if (on) setRoute(r) }, () => {}) }, 180); return () => { on = false; clearTimeout(id) } }, [d.text, pickedModel, hasImages, hasPdf, models, settings.router])

  const improve = async (m: Mode) => {
    const source = d.original ?? d.text; if (!source.trim() || working) return // always from the original, so styles can be compared
    if (m !== mode) void save({ promptOp: { ...settings.promptOp, mode: m } })
    setWorking(true)
    try {
      const byAI = engine === 'claude' || engine === 'ollama', local = optimize(source, { mode: m, engine: engine === 'ollama' ? 'rules' : engine === 'claude' ? 'templates' : engine })
      // Without an answer from Claude, the rules on this PC still do their part.
      const text = engine === 'ollama' ? await api.optimizeLocally(source, m) : engine === 'claude' ? await api.optimizeWithClaude(source, m, active, projectId).catch(() => null) : local.text
      if (useNexus.getState().active !== active) return setDraft({ text: text ?? local.text, original: source }, active ?? '')
      setDraft({ text: text ?? local.text, original: source }, active ?? ''); setOffline(engine === 'claude' && text === null)
      setReport(byAI && text !== null ? { changes: [], ambiguities: [], tokensBefore: Math.ceil(source.length / 4), tokensAfter: Math.ceil(text.length / 4) } : local)
    } catch (e) { fail(e) } finally { setWorking(false); box.current?.focus() }
  }
  // Commands: a menu over the box while a "/" is being typed.
  const spot = useRef<HTMLSpanElement>(null), [offline, setOffline] = useState(false), [caret, setCaret] = useState(0), [hidden, setHidden] = useState<string | null>(null), [at, setAt] = useState(0), [wheel, setWheel] = useState<{ from: number; to: number } | null>(null), closeWheel = useCallback(() => setWheel(null), [])
  const slash = hidden === d.text ? null : slashAt(d.text, Math.min(caret, d.text.length)), on = slash ? Math.min(at, slash.items.length - 1) : 0
  useEffect(() => setAt(0), [d.text])
  useEffect(() => { const type = () => { const el = box.current!; el.focus(); el.setSelectionRange(el.value.length, el.value.length); setCaret(el.value.length); setHidden(null) }; addEventListener('nexus:type', type); return () => removeEventListener('nexus:type', type) }, [])
  const write = (text: string, to = text.length) => { setDraft({ text, original: null }); setCaret(to); requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(to, to) }) }
  const pick = (i: number) => {
    const x = slash?.items[i]; if (!slash || !x) return
    const before = d.text.slice(0, slash.from), after = d.text.slice(caret), put = (s: string) => write(before + s + after, before.length + s.length)
    if (slash.command) { write(before + after.trimStart(), before.length); slash.command.run!(x.id); return }
    const c = commandNamed(x.id)!, rest = before + after
    if (c.choices) put(`/${c.name} `)
    else if (c.tool === 'color') { setWheel({ from: slash.from, to: caret }); setHidden(d.text) }
    else if (c.native) { write(`/${c.name}`); setHidden(`/${c.name}`); if (!busy) void send() }
    else if (c.fill) put(c.fill[settings.language === 'fr' ? 1 : 0])
    else { write(rest, slash.from); if (c.tool === 'folder') document.querySelector<HTMLElement>('[data-folder]')?.click(); else if (c.tool === 'attach') file.current!.click(); else if (c.tool === 'palette') useNexus.setState({ palette: true }); else c.run?.('') }
  }
  const colour = (text: string) => { if (!wheel) return; const before = d.text.slice(0, wheel.from), after = d.text.slice(wheel.to), put = `${text}${/^\s/.test(after) ? '' : ' '}`; setWheel(null); write(before + put + after, before.length + put.length) }
  const go = () => { if (working) return; const text = runFirst(d.text); if (text !== d.text.trimStart()) setDraft({ text, original: null }); if (runTyped(text)) return; if (text.trim() || d.attachments.length) void send() }
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (slash) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step) { e.preventDefault(); return setAt((on + step + slash.items.length) % slash.items.length) }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); return pick(on) }
      if (e.key === 'Escape') { e.preventDefault(); return setHidden(d.text) }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!busy || ((e.ctrlKey || e.metaKey) && full)) go() }
  }
  const found = [...new Set(d.text.match(/#[0-9a-f]{6}\b/gi) ?? [])].slice(0, 12)
  const changed = d.original !== null && d.original.trim() !== d.text.trim()
  return <div className="mx-auto w-full max-w-(--chat-width) px-4 pb-5">
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
      <div data-perch="2" className="flex items-center see rounded-ctl border border-line bg-surface">
        <button type="button" title={t(engine === 'claude' ? 'optimizeAI' : 'optimize')} disabled={!d.text.trim() || working} onClick={() => improve(mode)} className="flex items-center gap-2 px-3 py-1.5 text-[0.93rem] font-medium transition-colors enabled:hover:text-glow"><Sparkle size={15} className="text-accent" />{working ? t('optimizing') : 'Prompt OP'}</button>
        <Select label={t('mode')} value={mode} onChange={v => { const m = v as Mode; if (d.original !== null) void improve(m); else void save({ promptOp: { ...settings.promptOp, mode: m } }) }} className="border-l border-line py-1.5 pr-2 pl-2.5 text-[0.9rem] text-muted hover:text-text" options={MODES.map(m => ({ id: m, name: t(m), note: t(`${m}Note` as Key) }))} />
      </div>
      <WorkFolder disabled={busy} />
      <div data-perch="3" className="see flex rounded-ctl border border-line bg-surface">
        <button type="button" aria-pressed={settings.concise !== 'off'} aria-label={`${t('concise')}: ${t(`cc.${settings.concise}`)}`} title={`${t('concise')}: ${t(`cc.${settings.concise}`)}. ${t(`ccn.${settings.concise}`)}`} onClick={() => save({ concise: CONCISE[(CONCISE.indexOf(settings.concise) + 1) % CONCISE.length]! })} className={`press flex items-center gap-1.5 px-2.5 py-1.5 text-[0.9rem] ${settings.concise === 'off' ? 'text-muted hover:text-text' : 'text-accent'}`}><Zap size={15} fill={settings.concise === 'max' ? 'currentColor' : 'none'} />{settings.concise !== 'off' && t(`cc.${settings.concise}`)}</button>
        <button type="button" aria-pressed={settings.asks !== 'off'} aria-label={`${t('asks')}: ${t(`as.${settings.asks}`)}`} title={`${t('asks')}: ${t(`as.${settings.asks}`)}. ${t(`asn.${settings.asks}`)}`} onClick={() => save({ asks: ASKS[(ASKS.indexOf(settings.asks) + 1) % ASKS.length]! })} className={`press flex items-center gap-1.5 border-l border-line px-2.5 py-1.5 text-[0.9rem] ${settings.asks === 'off' ? 'text-muted hover:text-text' : 'text-accent'}`}><MessageCircleQuestion size={15} />{settings.asks === 'first' && t('as.first')}</button>
        <button type="button" aria-pressed={settings.web} aria-label={t('web')} title={`${t('web')}: ${t(settings.web ? 'webOn' : 'webOff')}`} onClick={() => save({ web: !settings.web })} className={`press border-l border-line px-2.5 py-1.5 ${settings.web ? 'text-accent' : 'text-muted hover:text-text'}`}><Globe size={15} /></button>
        <button type="button" aria-pressed={settings.access} aria-label={t('access')} title={`${t('access')}: ${t(settings.access ? 'accessOn' : 'accessOff')}`} onClick={() => save({ access: !settings.access })} className={`press border-l border-line px-2.5 py-1.5 ${settings.access ? 'text-accent' : 'text-muted hover:text-text'}`}><SquareTerminal size={15} /></button>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5 text-[0.9rem] text-muted">
        <span className={`truncate ${route && !pickedModel && full ? 'see rounded-ctl bg-surface px-2.5 py-1' : ''}`} aria-live="polite">{route && !pickedModel && full && `${t(`t.${route.classification.task}` as Key)}: ${route.model.name}, ${t(`r.${route.reasons[0]}` as Key)}`}</span>
        <ModelMenu routed={route?.model.name} />
      </div>
    </div>
    {d.original !== null && report && <div data-perch="4" className="rise frame mb-2 px-4 py-2.5 text-[0.9rem]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className="font-medium">{t(changed ? 'optimized' : 'unchanged')}</span>
        {changed && <span className="text-muted">{[...report.changes.map(c => `${t(`c.${c.id}` as Key)} (${c.count})`), `${report.tokensBefore} → ${report.tokensAfter} ${t('tokens')}`, offline && t('opOffline')].filter(Boolean).join(', ')}</span>}
        {changed && <span className="ml-auto flex"><Button kind="quiet" onClick={() => setShow(!showOriginal)}>{t(showOriginal ? 'hideOriginal' : 'seeOriginal')}</Button><Button kind="quiet" onClick={() => { setDraft({ text: d.original!, original: null }); setReport(null); setShow(false) }}>{t('restore')}</Button></span>}</div>
      {report.ambiguities.length > 0 && <ul className="mt-1 flex flex-wrap gap-x-4 text-muted">{report.ambiguities.map((a, i) => <li key={i}>{t(`a.${a.id}` as Key)}{a.excerpt && <span className="text-glow"> {a.excerpt}</span>}</li>)}</ul>}
      {showOriginal && <p className="mt-2 max-h-40 overflow-y-auto border-t border-line pt-2 whitespace-pre-wrap text-muted select-text">{d.original}</p>}
    </div>}
    {waiting.length > 0 && <ul aria-label={t('queued')} className="rise mb-2 grid gap-1 px-1 text-[0.9rem] text-muted">{waiting.map((x, i) => <li key={i} className="flex items-center gap-2"><Clock3 size={14} className="shrink-0 text-accent" /><span className="truncate text-text">{x}</span><span className="shrink-0">{t('queuedNote')}</span></li>)}</ul>}
    <div className="relative">{slash && !wheel && <SlashMenu slash={slash} on={on} setOn={setAt} pick={pick} />}<span ref={spot} aria-hidden className="absolute top-0 left-6" /><Pop open={!!wheel} stays tall={560} anchor={spot} onClose={closeWheel} className="wheel-pop">{wheel && <ColorWheel onPick={colour} />}</Pop>
    <div data-perch="1" className={`composer ${working ? 'working' : ''} rounded-card border border-line bg-surface transition-[border-color,box-shadow] duration-300 focus-within:border-accent/60`}>
      {d.attachments.length > 0 && <ul className="flex flex-wrap gap-2 px-3 pt-3">{d.attachments.map((a, i) => <li key={i} className="flex items-center gap-2 rounded-ctl border border-line py-1 pr-1 pl-2 text-[0.9rem]">{a.kind === 'image' ? <img alt="" src={`data:${a.mime};base64,${a.data}`} className="size-7 rounded object-cover" /> : <FileText size={15} className="text-muted" />}<span className="max-w-44 truncate">{a.name}</span><Icon label={`${t('detach')} ${a.name}`} className="size-6!" onClick={() => setDraft({ attachments: d.attachments.filter((_, j) => j !== i) })}><X size={13} /></Icon></li>)}</ul>}
      <div className="flex items-end gap-2 p-2">
        <Icon label={t('attach')} className="size-9!" onClick={() => file.current!.click()}><Paperclip size={18} /></Icon><input ref={file} type="file" multiple hidden onChange={e => { void addFiles([...e.target.files!], d.attachments); e.target.value = '' }} />
        <textarea ref={box} rows={1} aria-label={t('write')} placeholder={t(busy ? 'writeBusy' : 'write')} value={d.text} readOnly={working} aria-autocomplete="list" aria-controls={slash ? 'slash' : undefined} aria-activedescendant={slash ? `slash-${on}` : undefined} onChange={e => { setDraft({ text: e.target.value }); setCaret(e.target.selectionStart); setHidden(null) }} onSelect={e => setCaret(e.currentTarget.selectionStart)}
          onPaste={e => { if (e.clipboardData.files.length) { e.preventDefault(); void addFiles([...e.clipboardData.files], d.attachments) } }}
          onKeyDown={key} className="max-h-[40vh] min-h-9 flex-1 resize-none bg-transparent py-1.5 leading-6 select-text" />
        <Mic disabled={working} write={api.transcribe} put={x => { const id = active ?? '', was = useNexus.getState().drafts[id]?.text ?? ''; setDraft({ text: `${was}${was && !/\s$/.test(was) ? ' ' : ''}${x}`, spoken: true }, id) }} />
        {busy && full && <button type="button" title={t('sendNow')} aria-label={t('sendNow')} disabled={working} onClick={go} className="press flex h-9 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-[0.86rem] text-muted hover:text-text">{t('ctrlEnter')}<ArrowUp size={16} className="text-accent" /></button>}
        {busy ? <button type="button" aria-label={t('stop')} title={t('stop')} onClick={() => api.stop(active!)} className="pop-in grid size-9 shrink-0 place-items-center rounded-full border border-accent text-accent"><Square size={13} fill="currentColor" /></button>
          : <button type="button" aria-label={t('send')} title={t('send')} disabled={!full || working} onClick={go} className="send grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition-colors enabled:hover:bg-glow"><ArrowUp size={18} strokeWidth={2.4} /></button>}
      </div>
      {found.length > 0 && <div className="flex flex-wrap gap-2 border-t border-line px-3 py-2">{found.map(x => <span key={x} className="flex items-center gap-1.5 font-mono text-[0.82rem] text-muted"><span className="size-3.5 rounded-full border border-line" style={{ background: x }} />{x}</span>)}</div>}
    </div></div>
  </div>
}
