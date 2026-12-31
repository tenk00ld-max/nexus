import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { News } from '../../../shared/api.ts'
import { useT, type Key } from '../i18n.ts'
import { api, attempt, useNexus } from '../store.ts'
import { monthName } from '../month.ts'
import { Button, Mark } from './ui.tsx'

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); useEffect(() => { ref.current!.showModal() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} className="rise w-[min(33rem,calc(100vw-2rem))] p-7"><div className="flex items-center gap-3.5"><Mark size={34} /><h2 className="title text-[1.55rem]">{title}</h2></div>{children}</dialog>
}
/** What shows up when NEXUS starts: what the last update brought, then the next one if there is one. */
export function Launch() {
  const t = useT(), lang = useNexus(s => s.settings.language), u = useNexus(s => s.update), [news, setNews] = useState<News[]>([]), [due, setDue] = useState<string | null>(null), [later, setLater] = useState(false), [asked, setAsked] = useState(false)
  useEffect(() => { void api.news().then(setNews, () => {}); void api.monthDue().then(setDue, () => {}) }, [])
  if (news.length) { const close = () => { setNews([]); void attempt(api.newsSeen()) }
    return <Dialog key="news" title={`${t('nowIn')} ${news[0]!.version}`} onClose={close}><div className="mt-5 max-h-[55vh] space-y-5 overflow-y-auto pr-2">{news.map((n, i) => <section key={n.version}>{i > 0 && <h3 className="mb-1.5 text-muted">{t('version')} {n.version}</h3>}<ul className="list-disc space-y-2 pl-5 marker:text-accent">{n.items.map(([en, fr]) => <li key={en}>{lang === 'fr' ? fr : en}</li>)}</ul></section>)}</div><Button kind="main" className="mt-6" autoFocus onClick={close}>{t('gotIt')}</Button></Dialog> }
  if (due) { const close = () => { setDue(null); void attempt(api.monthSeen(due)) }
    return <Dialog key="month" title={t('monthReady').replace('{m}', monthName(due, lang))} onClose={close}><p className="mt-4 text-[1.05rem]">{t('monthReadyNote')}</p><div className="mt-6 flex gap-2"><Button kind="main" autoFocus onClick={() => { close(); useNexus.setState({ view: 'month', month: due }) }}>{t('monthSee')}</Button><Button kind="quiet" onClick={close}>{t('notNow')}</Button></div></Dialog> }
  const failed = asked && u?.state === 'error'
  if (!u || later || !(failed || ['available', 'downloading', 'ready'].includes(u.state))) return null
  const go = () => { setAsked(true); void attempt(api.installUpdate()) }
  return <Dialog key="update" title={t(failed ? 'updateFailed' : 'updateTitle')} onClose={() => setLater(true)}>
    <p className="mt-4 text-[1.05rem]">{failed ? u.detail : u.state === 'available' ? <>{t('updateOffer')} <b>{u.version}</b>. {t('updateHow')}</> : t(`v.${u.state}` as Key)}{u.state === 'downloading' && ` ${u.percent} %`}</p>
    {u.state === 'downloading' && <div role="progressbar" aria-label={t('v.downloading')} aria-valuenow={u.percent} className="mt-4 h-1.5 rounded-full bg-text/10"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${u.percent}%` }} /></div>}
    <div className="mt-6 flex gap-2">{failed ? <Button kind="main" onClick={() => { setAsked(false); void attempt(api.checkForUpdate()) }}>{t('tryAgain')}</Button> : u.state !== 'downloading' && <Button kind="main" autoFocus onClick={go}>{t(u.state === 'ready' ? 'restart' : 'updateNow')}</Button>}<Button kind="quiet" onClick={() => setLater(true)}>{t(u.state === 'downloading' ? 'hide' : 'notNow')}</Button></div>
  </Dialog>
}
