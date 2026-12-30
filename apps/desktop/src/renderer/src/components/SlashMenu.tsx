import { useEffect, useRef } from 'react'
import type { Slash } from '../commands.ts'
import { useT, type Key } from '../i18n.ts'

/** Commands that fit what is being typed after a "/". The keys stay with the text box. */
export function SlashMenu({ slash, on, setOn, pick }: { slash: Slash; on: number; setOn: (i: number) => void; pick: (i: number) => void }) {
  const t = useT(), list = useRef<HTMLUListElement>(null); let last = ''
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [on, slash])
  return <ul ref={list} id="slash" role="listbox" aria-label={t('commands')} className="slash absolute inset-x-0 bottom-full z-20 mb-2 max-h-80 overflow-y-auto p-1.5">
    {slash.items.map((x, i) => { const head = x.group && x.group !== last ? (last = x.group) : null; return [head && <li key={`g${head}${i}`} role="presentation" className="px-3 pt-2 pb-1 text-[0.8rem] text-muted">{t(`sg.${head}` as Key)}</li>,
      <li key={x.id} id={`slash-${i}`} role="option" aria-selected={i === on} onPointerMove={() => { if (i !== on) setOn(i) }} onPointerDown={e => { e.preventDefault(); pick(i) }} className={`flex cursor-pointer items-baseline gap-3 rounded-ctl px-3 py-1.5 ${i === on ? 'bg-accent/16' : ''}`}><span className={`shrink-0 font-medium ${x.group ? 'min-w-32 text-glow' : ''}`}>{x.name}</span><span className="min-w-0 truncate text-[0.9rem] text-muted">{x.note}</span></li>] })}
  </ul>
}
