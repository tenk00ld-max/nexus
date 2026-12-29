/** Finds the skin of a Minecraft account through Mojang's public service. */
export async function fetchSkin(player: string, get: typeof fetch = fetch): Promise<string> {
  const name = player.trim(); if (!/^\w{2,16}$/.test(name)) throw new Error('bad-player')
  const ask = async (url: string) => { try { return await get(url, { signal: AbortSignal.timeout(8000) }) } catch { throw new Error('skin-offline') } }
  const found = await ask(`https://api.mojang.com/users/profiles/minecraft/${name}`)
  if (found.status === 404 || found.status === 204) throw new Error('no-player'); if (!found.ok) throw new Error('skin-offline')
  const { id } = await found.json() as { id?: string }; if (!id || !/^[0-9a-f]{32}$/i.test(id)) throw new Error('no-player')
  const profile = await ask(`https://sessionserver.mojang.com/session/minecraft/profile/${id}`); if (!profile.ok) throw new Error('skin-offline')
  const { properties = [] } = await profile.json() as { properties?: { name: string; value: string }[] }, value = properties.find(p => p.name === 'textures')?.value
  const url = value && (JSON.parse(Buffer.from(value, 'base64').toString()) as { textures?: { SKIN?: { url?: string } } }).textures?.SKIN?.url
  if (!url) throw new Error('no-skin')
  const u = new URL(url.replace(/^http:/, 'https:')); if (u.host !== 'textures.minecraft.net') throw new Error('no-skin')
  const file = await ask(u.href), png = Buffer.from(await file.arrayBuffer())
  if (!file.ok || png.length > 250_000 || png.readUInt32BE(0) !== 0x89504e47) throw new Error('no-skin')
  return `data:image/png;base64,${png.toString('base64')}`
}
