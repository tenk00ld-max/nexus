import { RefreshCw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { ProviderId } from '@nexus/core'
import { Button, Page, Row, Switch } from '../components/ui.tsx'
import { explain, useT, type Key } from '../i18n.ts'
import { api, attempt, refreshAIs, save, useNexus } from '../store.ts'

function Provider({ id, name, desc, perms, children }: { id: ProviderId; name: string; desc: string; perms: string; children: ReactNode }) {
  const t = useT(), { settings, status, models } = useNexus(), s = status?.find(x => x.id === id), state = s?.state ?? 'checking', mine = models.filter(m => m.provider === id)
  const help = state === 'missing' ? (id === 'ollama' ? 'unreachable' : 'missing') : state === 'signed-out' ? 'signed-out' : null
  return <section className="border-t border-line py-7 first:border-0 first:pt-0">
    <div className="flex items-start justify-between gap-6"><div><h2 className="text-[1.13rem] font-semibold">{name}</h2><p className="max-w-[60ch] text-muted">{desc}</p></div><span className="flex shrink-0 items-center gap-2 pt-1 text-[0.93rem]"><span className={`size-2 rounded-full ${state === 'ready' ? 'bg-accent' : 'border border-muted'}`} />{t(`s.${state}` as Key)}{s?.version && <span className="text-muted">{s.version}</span>}</span></div>
    {help && <p className="mt-3 rounded-card border border-accent/40 bg-accent/8 px-4 py-2.5">{explain(settings.language, help).text}</p>}{state === 'error' && <pre className="mt-3 text-[0.88rem] whitespace-pre-wrap text-muted select-text">{s?.detail}</pre>}
    <div className="mt-3"><Switch label={t('enabled')} on={settings.integrations[id]} onChange={v => save({ integrations: { ...settings.integrations, [id]: v } })} /><Row label={t('perms')}><span className="text-muted">{perms}</span></Row>{mine.length > 0 && <Row label={t('models')}><span className="text-muted">{mine.map(m => m.name).join(', ')}</span></Row>}{children}</div></section>
}
export function Integrations() {
  const t = useT(), s = useNexus(x => x.settings), [url, setUrl] = useState(s.ollamaUrl)
  const later: [string, Key][] = [['Link', 'linkDesc'], ['Emerald', 'emeraldDesc'], ['MCP', 'mcpDesc']]
  const program = async (p: Promise<typeof s>) => { const r = await attempt(p); if (r) { useNexus.setState({ settings: r }); void refreshAIs() } }
  return <Page title={t('integrations')} intro={t('integrationsIntro')} action={<Button onClick={refreshAIs}><RefreshCw size={15} />{t('check')}</Button>}>
    <Provider id="claude-code" name="Claude Code" desc={t('claudeDesc')} perms={t('claudePerms')}><Switch label={t('useSkills')} hint={t('useSkillsHint')} on={s.claude.skills} onChange={skills => save({ claude: { ...s.claude, skills } })} /><Switch label={t('useConnectors')} hint={t('useConnectorsHint')} on={s.claude.connectors} onChange={connectors => save({ claude: { ...s.claude, connectors } })} /><div className="mt-2 flex flex-wrap items-center gap-3"><Button kind="main" onClick={() => { void attempt(api.connectClaude()).then(() => setTimeout(() => { void refreshAIs() }, 1500)) }}>{s.language === 'fr' ? 'Connecter Claude automatiquement' : 'Connect Claude automatically'}</Button><Button onClick={() => program(api.pickClaude())}>{t('pickFile')}</Button>{s.claudePath && <><code className="truncate font-mono text-[0.88rem] text-muted">{s.claudePath}</code><Button kind="quiet" onClick={() => program(api.forgetClaude())}>{t('autoFind')}</Button></>}</div></Provider>
    <Provider id="ollama" name="Ollama" desc={t('ollamaDesc')} perms={t('ollamaPerms')}><Row label={t('address')}><form className="flex gap-2" onSubmit={e => { e.preventDefault(); void save({ ollamaUrl: url.trim() }) }}><input aria-label={t('address')} value={url} onChange={e => setUrl(e.target.value)} className="field font-mono" />{url !== s.ollamaUrl && <Button type="submit" kind="main">{t('save')}</Button>}</form></Row></Provider>
    {later.map(([name, desc]) => <section key={name} className="flex items-start justify-between gap-6 border-t border-line py-6"><div><h2 className="text-[1.13rem] font-semibold">{name}</h2><p className="max-w-[60ch] text-muted">{t(desc)}</p></div><span className="shrink-0 pt-1 text-[0.93rem] text-muted">{t('s.later')}</span></section>)}
  </Page>
}
