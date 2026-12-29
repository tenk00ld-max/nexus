import { SITE } from './config.ts'

const put = (id: string, text: string) => { const e = document.getElementById(id); if (e && text) e.textContent = text }
put('publisher', SITE.publisher); put('host', SITE.host)
if (SITE.publisher && SITE.host) document.getElementById('legal-missing')?.remove()
const contact = document.getElementById('contact')
if (contact && SITE.contactEmail) { const a = document.createElement('a'); a.href = `mailto:${SITE.contactEmail}`; a.textContent = SITE.contactEmail; contact.replaceChildren('Write to ', a, '.') }
else if (contact && SITE.repository) { const a = document.createElement('a'); a.href = `https://github.com/${SITE.repository}/issues`; a.textContent = 'open an issue on GitHub'; contact.replaceChildren('To report a problem or suggest an idea, ', a, '. Issues are public, so leave out anything private.') }

// Full screen, where the browser has it (not on iPhone).
if (document.fullscreenEnabled) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'full'
  const show = () => { const on = !!document.fullscreenElement; b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); b.title = b.getAttribute('aria-label')!; b.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${on ? 'M6 1v5H1M10 1v5h5M6 15v-5H1M10 15v-5h5' : 'M1 6V1h5M15 6V1h-5M1 10v5h5M15 10v5h-5'}"/></svg>` }
  b.onclick = () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }
  document.addEventListener('fullscreenchange', show); show(); document.querySelector('.top')?.append(b)
}
