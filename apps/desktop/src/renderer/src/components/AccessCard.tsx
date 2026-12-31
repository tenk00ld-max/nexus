import { FilePen, FileSearch, Globe, MousePointerClick, SquareTerminal, type LucideIcon } from 'lucide-react'
import type { AccessAnswer, AccessAsk } from '../../../shared/api.ts'
import { useT } from '../i18n.ts'
import { api, attempt, open, useNexus } from '../store.ts'
import { Button } from './ui.tsx'

const ICON: Record<AccessAsk['kind'], LucideIcon> = { run: SquareTerminal, read: FileSearch, write: FilePen, page: Globe, act: MousePointerClick }
/** What Claude wants to do on this PC, word for word, and the person's answer. Nothing is focused: a key pressed while typing must not say yes. */
export function AccessCard() {
  const t = useT(), active = useNexus(s => s.active), all = useNexus(s => s.asks), mine = all.filter(a => a.conversationId === active), a = mine[0]; if (!a) return null
  const I = ICON[a.kind], say = (how: AccessAnswer) => attempt(api.answerAsk(a.id, how))
  return <div className="mx-auto w-full max-w-(--chat-width) px-4 pb-2.5"><div key={a.id} role="alertdialog" aria-label={t(`ac.${a.kind}`)} className="rise frame border-accent/55! px-4 py-3.5">
    <p className="flex items-center gap-2.5 font-semibold"><I size={18} className="shrink-0 text-accent" />{t(`ac.${a.kind}`)}{mine.length > 1 && <span className="ml-auto text-[0.88rem] font-normal text-muted">1 / {mine.length}</span>}</p>
    {a.why && <p className="mt-1 text-muted">{a.why}</p>}
    <pre tabIndex={0} aria-label={t('acWhat')} className="mt-2.5 max-h-44 overflow-auto rounded-ctl border border-line bg-text/5 px-3 py-2 font-mono text-[0.86rem] whitespace-pre-wrap wrap-anywhere select-text">{a.what}</pre>
    {a.detail && <details className="mt-2 text-[0.93rem]"><summary className="w-fit cursor-pointer text-muted hover:text-text">{t('acDetail')}</summary><pre className="mt-1.5 max-h-60 overflow-auto rounded-ctl border border-line px-3 py-2 font-mono text-[0.84rem] whitespace-pre-wrap wrap-anywhere select-text">{a.detail}</pre></details>}
    <div className="mt-3 flex flex-wrap items-center gap-2"><Button kind="main" onClick={() => say('once')}>{t('acOnce')}</Button><Button title={t(`acn.${a.kind}`)} onClick={() => say('always')}>{t(`aca.${a.kind}`)}</Button><Button kind="quiet" onClick={() => say('no')}>{t('acNo')}</Button></div>
  </div></div>
}
/** Claude waits for an answer in a conversation that is not on screen. */
export function AccessElsewhere() {
  const t = useT(), a = useNexus(s => s.asks.find(x => s.view !== 'workspace' || x.conversationId !== s.active)), title = useNexus(s => s.conversations.find(c => c.id === a?.conversationId)?.title), temporary = useNexus(s => s.temporary && s.active === a?.conversationId); if (!a) return null
  return <div role="status" className="rise absolute top-15 left-1/2 z-30 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-card border border-accent/55 bg-solid/95 py-2 pr-2 pl-4 shadow-2xl"><span className="min-w-0"><span className="block font-medium">{t('acWaits')}</span>{title && <span className="block truncate text-[0.88rem] text-muted">{title}</span>}</span><Button kind="main" onClick={() => temporary ? useNexus.setState({ view: 'workspace' }) : open(a.conversationId)}>{t('acSee')}</Button></div>
}
