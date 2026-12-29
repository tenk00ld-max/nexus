export interface Release { version: string; size: number; date: string; notes: string; link: string }

/** Reads GitHub's answer. Returns null unless it holds a published Windows installer from this very repository. */
export function readRelease(data: unknown, repository: string): Release | null {
  const r = data as { draft?: boolean; tag_name?: string; name?: string; body?: string; published_at?: string; assets?: { name: string; size: number; browser_download_url: string }[] } | null
  if (!r || r.draft || !Array.isArray(r.assets) || !r.published_at) return null
  const a = r.assets.find(x => /\.exe$/i.test(x.name) && x.browser_download_url.startsWith(`https://github.com/${repository}/releases/download/`))
  return a ? { version: r.tag_name ?? r.name ?? '', size: a.size, date: r.published_at, notes: r.body ?? '', link: a.browser_download_url } : null
}
export async function latestRelease(repository: string): Promise<Release | null> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) return null
  const r = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, { headers: { accept: 'application/vnd.github+json' } })
  if (!r.ok && r.status !== 404) throw new Error(`GitHub answered ${r.status}`) // 404 only means that nothing is published
  return r.ok ? readRelease(await r.json(), repository) : null
}
