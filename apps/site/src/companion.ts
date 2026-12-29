import type { Buddy, Mood, Perch } from '@nexus/buddy'
import type { Space } from './space.ts'

const MOODS: [Mood, string][] = [['think', 'Think'], ['write', 'Write'], ['happy', 'Celebrate'], ['sad', 'Sulk'], ['sleep', 'Sleep']]
/** The hole spits the buddy out, then it lives on the page and visits what is on screen. */
export async function startBuddy(space: Space) {
  const { loadSkin, mountBuddy } = await import('@nexus/buddy'), home = document.getElementById('buddy')!, note = document.getElementById('skin-note')!
  const spots = [...document.querySelectorAll<HTMLElement>('[data-perch]')]
  const perches = (): Perch[] => spots.map(e => e.getBoundingClientRect()).filter(b => b.top > 150 && b.top < innerHeight - 20).map(b => ({ left: b.left, right: b.right, y: b.top }))
  const height = () => innerWidth < 860 ? 74 : 112
  const buddy: Buddy | null = mountBuddy({ perches, floor: false, height: height(), label: 'Your buddy. Click to say hello, drag to throw.', calm: space.calm }); if (!buddy) { home.hidden = true; return }
  addEventListener('resize', () => buddy.set({ height: height() }))
  setTimeout(() => { space.flare(1.2); buddy.launch(space.hole.x, space.hole.y, innerWidth < 860 ? -120 : 380, -620) }, space.calm ? 0 : 1400)
  let rest = 0
  document.getElementById('buddy-moods')!.append(...MOODS.map(([m, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { clearTimeout(rest); buddy.mood(m); rest = window.setTimeout(() => buddy.mood('free'), 6000) }; return b }))
  const wear = async (src: string, done: string, failed: string) => { try { buddy.set({ skin: await loadSkin(src) }); buddy.mood('happy'); note.textContent = done } catch { buddy.mood('sad'); note.textContent = failed } }
  document.getElementById('skin-form')!.onsubmit = e => {
    e.preventDefault(); const name = (document.getElementById('player') as HTMLInputElement).value.trim()
    if (!/^\w{2,16}$/.test(name)) { note.textContent = 'A Minecraft username has 2 to 16 letters, digits or underscores.'; return }
    note.textContent = 'Fetching the skin.'; void wear(`https://mc-heads.net/skin/${name}`, `Your buddy now wears the skin of ${name}. An unknown name gives a default skin.`, 'The skin could not be fetched. mc-heads.net may be busy, or unreachable from here. A skin file works too.')
  }
  const file = document.getElementById('skin-file') as HTMLInputElement
  file.onchange = async () => { const f = file.files?.[0]; file.value = ''; if (!f) return; const url = URL.createObjectURL(f); await wear(url, 'Your buddy changed clothes. The file stayed in your browser.', 'This picture is not a Minecraft skin (64 by 64 pixels).'); URL.revokeObjectURL(url) }
}
