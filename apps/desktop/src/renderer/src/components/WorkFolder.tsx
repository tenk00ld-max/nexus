import { Ban, Cloud, Folder, FolderPlus } from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import type { Conversation } from '../../../shared/api.ts'
import { useT } from '../i18n.ts'
import { api, attempt, useNexus } from '../store.ts'
import { Pop } from './Pop.tsx'

const CLOUD = 'https://claude.ai/code'

/** Where the AI works: nowhere, a folder of this PC, or Claude’s own cloud (which lives on the web). */
export function WorkFolder({ disabled }: { disabled: boolean }) {
  const t = useT(), { projects, projectId, active } = useNexus(), [open, setOpen] = useState(false), at = useRef<HTMLSpanElement>(null), close = useCallback(() => setOpen(false), [])
  const current = projects.find(p => p.id === projectId)
  const use = async (id: string | null) => {
    if (active) { const c: Conversation | undefined = await attempt(api.editConversation(active, { projectId: id })); if (!c) return; useNexus.setState(s => ({ conversations: s.conversations.map(x => x.id === c.id ? c : x) })) }
    useNexus.setState({ projectId: id })
  }
  const Choice = ({ icon, name, note, on, pick }: { icon: ReactNode; name: string; note?: string; on?: boolean; pick: () => void }) =>
    <button type="button" aria-pressed={!!on} onClick={() => { close(); pick() }} className={`flex w-full items-center gap-2.5 rounded-ctl px-2.5 py-1.5 text-left hover:bg-text/7 ${on ? 'bg-text/9' : ''}`}>{icon}<span className="min-w-0"><span className="block truncate">{name}</span>{note && <span className="block truncate text-[0.82rem] text-muted">{note}</span>}</span></button>
  return <span ref={at} data-perch="3" className="see flex min-w-0 max-w-56 rounded-ctl border border-line bg-surface">
    <button type="button" data-folder aria-haspopup="true" aria-expanded={open} aria-label={t('workFolder')} title={current?.folder ?? t('workFolder')} disabled={disabled} onClick={() => setOpen(!open)} className="flex min-w-0 items-center gap-2 px-2.5 py-1.5 text-text disabled:opacity-60">{current?.folder ? <Folder size={15} className="shrink-0 text-accent" /> : <Ban size={15} className="shrink-0 text-muted" />}<span className="truncate">{current?.name ?? t('noWork')}</span></button>
    <Pop open={open} anchor={at} onClose={close} wide={270} className="p-1">
      <Choice icon={<Ban size={16} />} name={t('noWork')} note={t('noFolderNote')} on={!projectId} pick={() => void use(null)} />
      {projects.map(p => <Choice key={p.id} icon={<Folder size={16} />} name={p.name} note={p.folder ?? t('noFolderNote')} on={p.id === projectId} pick={() => void use(p.id)} />)}
      <Choice icon={<FolderPlus size={16} />} name={t('pickWork')} pick={async () => { const p = await attempt(api.pickWorkFolder()); if (!p) return; useNexus.setState({ projects: await api.projects() }); await use(p.id) }} />
      <Choice icon={<Cloud size={16} />} name={t('cloud')} note={t('cloudNote')} pick={() => window.open(CLOUD, '_blank', 'noopener')} />
    </Pop>
  </span>
}
