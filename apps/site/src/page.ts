import { SITE } from './config.ts'

const put = (id: string, text: string) => { const e = document.getElementById(id); if (e && text) e.textContent = text }
put('publisher', SITE.publisher); put('host', SITE.host)
if (SITE.publisher && SITE.host) document.getElementById('legal-missing')?.remove()
const contact = document.getElementById('contact')
if (contact && SITE.contactEmail) { const a = document.createElement('a'); a.href = `mailto:${SITE.contactEmail}`; a.textContent = SITE.contactEmail; contact.replaceChildren('Write to ', a, '.') }
else if (contact && SITE.repository) { const a = document.createElement('a'); a.href = `https://github.com/${SITE.repository}/issues`; a.textContent = 'open an issue on GitHub'; contact.replaceChildren('To report a problem or suggest an idea, ', a, '. Issues are public, so leave out anything private.') }
