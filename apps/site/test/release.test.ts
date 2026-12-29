import { expect, it } from 'vitest'
import { latestRelease, readRelease } from '../src/release.ts'

const asset = { name: 'NEXUS-0.1.0.exe', size: 9e7, browser_download_url: 'https://github.com/me/nexus/releases/download/v0.1.0/NEXUS-0.1.0.exe' }
const good = { tag_name: 'v0.1.0', published_at: '2027-01-01T00:00:00Z', body: 'First', assets: [asset] }
it('reads a release', () => expect(readRelease(good, 'me/nexus')).toMatchObject({ version: 'v0.1.0', link: asset.browser_download_url }))
it.each([[null], [{}], [{ ...good, draft: true }], [{ ...good, assets: [] }], [{ ...good, assets: [{ ...asset, name: 'source.zip' }] }], [{ ...good, assets: [{ ...asset, browser_download_url: 'https://evil.example/NEXUS.exe' }] }]])('offers no download for %j', bad => expect(readRelease(bad, 'me/nexus')).toBeNull())
it('asks nobody while no repository is set', async () => expect(await latestRelease('')).toBeNull())

it('tells "nothing published" from "GitHub refuses"', async () => {
  const { latestRelease } = await import('../src/release.ts'), was = globalThis.fetch, answer = (status: number) => { globalThis.fetch = (async () => new Response('{}', { status })) as typeof fetch }
  try { answer(404); expect(await latestRelease('me/nexus')).toBeNull(); answer(403); await expect(latestRelease('me/nexus')).rejects.toThrow('403') } finally { globalThis.fetch = was }
})
