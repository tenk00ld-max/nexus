import { itemIcon } from '@nexus/buddy'
import { item } from '@nexus/core'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useT } from '../i18n.ts'
import { buddyRef } from '../secret.ts'
import { useNexus } from '../store.ts'
import { Button, Icon } from './ui.tsx'

/** A new level, said once. The buddy already wears what it got. */
export function LevelUp() {
  const t = useT(), gained = useNexus(s => s.gained), level = useNexus(s => s.progress?.level ?? 1), l = useNexus(s => s.settings.language) === 'fr' ? 1 : 0, close = () => useNexus.setState({ gained: [] })
  useEffect(() => { if (!gained.length) return; const say = setTimeout(() => buddyRef.current?.say(`${t('levelUp').replace('{n}', String(level))} !`), 2600), id = setTimeout(close, 14_000); return () => { clearTimeout(say); clearTimeout(id) } }, [gained]) // eslint-disable-line
  if (!gained.length) return null
  return <div role="status" className="level-up rise absolute top-15 left-1/2 z-30 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-4 rounded-card border border-accent/55 bg-solid/95 py-2.5 pr-2 pl-3 shadow-2xl"><span className="flex">{gained.slice(0, 4).map(id => <img key={id} alt="" src={itemIcon(id)} className="pixel size-10" />)}</span><span><b className="block font-semibold">{t('levelUp').replace('{n}', String(level))}</b><span className="text-[0.93rem] text-muted">{gained.map(id => item(id)?.name[l]).join(', ')}</span></span><Button kind="main" onClick={() => { close(); useNexus.setState({ view: 'settings', tab: 'buddy' }) }}>{t('levelSee')}</Button><Icon label={t('close')} onClick={close}><X size={15} /></Icon></div>
}
