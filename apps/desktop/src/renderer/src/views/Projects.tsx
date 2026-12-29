import { FolderOpen, MessageSquarePlus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Project } from '../../../shared/api.ts'
import { Button, Page, Sure, Switch } from '../components/ui.tsx'
import { useT } from '../i18n.ts'
import { api, attempt, open, useNexus } from '../store.ts'

const reload = async () => useNexus.setState({ projects: await api.projects(), conversations: await api.conversations() })
function Card({ p }: { p: Project }) {
  const t = useT(), [e, setE] = useState(p), dirty = e.name !== p.name || e.notes !== p.notes
  const put = async (x: Project) => { if (await attempt(api.saveProject({ id: x.id, name: x.name, notes: x.notes, canRead: x.canRead, canWrite: x.canWrite }))) await reload() }
  return <section className="border-t border-line py-7 first:border-0 first:pt-0">
    <div className="flex items-center gap-3"><input aria-label={t('name')} value={e.name} maxLength={80} onChange={v => setE({ ...e, name: v.target.value })} className="bare min-w-0 flex-1 rounded-ctl bg-transparent text-[1.35rem] font-medium focus:bg-surface" /><Button onClick={() => open(null, p.id)}><MessageSquarePlus size={16} />{t('openChat')}</Button><Sure label={t('remove')} onYes={async () => { await attempt(api.deleteProject(p.id)); useNexus.setState(s => ({ projectId: s.projectId === p.id ? null : s.projectId })); await reload() }}><Trash2 size={16} /></Sure></div>
    <label className="mt-4 block text-[0.93rem] text-muted">{t('notes')}<textarea rows={3} value={e.notes} maxLength={20000} onChange={v => setE({ ...e, notes: v.target.value })} className="field mt-1.5 text-text select-text" /></label>
    {dirty && <Button kind="main" className="mt-3" disabled={!e.name.trim()} onClick={() => put({ ...e, canRead: p.canRead, canWrite: p.canWrite })}>{t('save')}</Button>}
    <div className="mt-4 flex flex-wrap items-center gap-3"><Button onClick={async () => { await attempt(api.pickProjectFolder(p.id)); await reload() }}><FolderOpen size={16} />{t('pickFolder')}</Button>{p.folder && <><code className="min-w-0 truncate font-mono text-[0.88rem] text-muted select-text">{p.folder}</code><Button kind="quiet" onClick={async () => { await attempt(api.forgetProjectFolder(p.id)); await reload() }}>{t('forget')}</Button></>}</div>
    {p.folder && <div className="mt-2"><Switch label={t('canRead')} hint={t('canReadHint')} on={p.canRead} onChange={canRead => put({ ...p, canRead, canWrite: canRead && p.canWrite })} /><Switch label={t('canWrite')} hint={t('canWriteHint')} on={p.canWrite} onChange={canWrite => put({ ...p, canWrite, canRead: canWrite || p.canRead })} /></div>}
  </section>
}
export function Projects() {
  const t = useT(), projects = useNexus(s => s.projects)
  const add = async () => { await attempt(api.saveProject({ name: t('newProject'), notes: '', canRead: false, canWrite: false })); await reload() }
  return <Page title={t('projects')} intro={t('projectsIntro')} action={<Button kind="main" onClick={add}><Plus size={16} />{t('newProject')}</Button>}>{projects.length ? projects.map(p => <Card key={p.id} p={p} />) : <p className="text-muted">{t('noProjects')}</p>}</Page>
}
