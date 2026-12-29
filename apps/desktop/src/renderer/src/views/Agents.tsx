import { DEFAULT_PERSONALITY, PERSONALITY_OPTIONS, personalityPrompt, type Personality } from '@nexus/core'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Choice, Page, Row, Sure } from '../components/ui.tsx'
import { useT, type Key } from '../i18n.ts'
import { save, useNexus } from '../store.ts'

export function Agents() {
  const t = useT(), { personalities: all, personalityId } = useNexus(s => s.settings), [id, setId] = useState(personalityId), saved = all.find(p => p.id === id) ?? all[0]!, [p, setP] = useState<Personality>(saved)
  useEffect(() => setP(saved), [id]) // eslint-disable-line
  const dirty = JSON.stringify(p) !== JSON.stringify(saved), put = (x: Personality) => save({ personalities: all.map(y => y.id === x.id ? x : y) })
  const add = () => { const n = { ...DEFAULT_PERSONALITY, id: crypto.randomUUID(), name: t('newAgent') }; void save({ personalities: [...all, n] }); setId(n.id) }
  return <Page title={t('agents')} intro={t('agentsIntro')} action={<Button onClick={add}><Plus size={16} />{t('newAgent')}</Button>}>
    <div className="grid gap-10 min-[900px]:grid-cols-[14rem_minmax(0,1fr)]">
      <ul className="space-y-1">{all.map(x => <li key={x.id}><button type="button" aria-current={x.id === saved.id} onClick={() => setId(x.id)} className={`flex w-full items-center justify-between gap-2 rounded-ctl px-3 py-2 text-left ${x.id === saved.id ? 'bg-text/9' : 'hover:bg-text/5'}`}><span className="truncate">{x.name}</span>{x.id === personalityId && <span className="text-[0.86rem] whitespace-nowrap text-accent">{t('inUse')}</span>}</button></li>)}</ul>
      <div><Row label={t('name')}><input aria-label={t('name')} maxLength={60} value={p.name} onChange={e => setP({ ...p, name: e.target.value })} className="field" /></Row>
        {(Object.keys(PERSONALITY_OPTIONS) as (keyof typeof PERSONALITY_OPTIONS)[]).map(k => <Row key={k} label={t(k)}><Choice label={t(k)} value={p[k] as string} options={PERSONALITY_OPTIONS[k].map(o => ({ id: o as string, name: t(`o.${o}` as Key) }))} onChange={v => setP({ ...p, [k]: v })} /></Row>)}
        <Row label={t('rules')}><textarea aria-label={t('rules')} rows={4} value={p.rules.join('\n')} onChange={e => setP({ ...p, rules: e.target.value.split('\n').slice(0, 50) })} className="field select-text" /></Row>
        <details className="py-3"><summary className="cursor-pointer text-muted hover:text-text">{t('see')}</summary><p className="mt-2 rounded-card bg-panel p-4 text-[0.93rem] whitespace-pre-wrap select-text">{personalityPrompt(p)}</p></details>
        <div className="mt-4 flex items-center gap-2"><Button kind="main" disabled={!dirty || !p.name.trim()} onClick={() => put(p)}>{t('save')}</Button><Button disabled={p.id === personalityId || dirty} onClick={() => save({ personalityId: p.id })}>{t('use')}</Button>
          {all.length > 1 && <Sure label={t('remove')} onYes={() => { const rest = all.filter(x => x.id !== p.id); void save({ personalities: rest, ...(p.id === personalityId ? { personalityId: rest[0]!.id } : {}) }); setId(rest[0]!.id) }}><Trash2 size={16} /></Sure>}</div></div>
    </div></Page>
}
