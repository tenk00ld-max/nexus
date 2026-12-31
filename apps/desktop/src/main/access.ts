import type { Access } from '../shared/api.ts'

// Characters that could make a command look like another one are written out.
const plain = (s: string) => s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, c => `\\u${c.charCodeAt(0).toString(16)}`)
const str = (v: unknown) => typeof v === 'string' ? plain(v) : ''

/** What the person is asked about a tool Claude wants to use. Null for a tool that is never allowed this way. */
export function accessOf(tool: string, input: any): Access | null {
  const why = str(input?.description).slice(0, 300), a = (kind: Access['kind'], what: string, detail = ''): Access | null => what ? { kind, what, why, detail } : null
  switch (tool) {
    case 'Bash': case 'PowerShell': return a('run', str(input?.command)) // whole, however long: nothing may hide at the end
    case 'Read': return a('read', str(input?.file_path))
    case 'Glob': case 'Grep': return a('read', [str(input?.path), str(input?.pattern)].filter(Boolean).join('  '))
    case 'Write': return a('write', str(input?.file_path), str(input?.content))
    case 'Edit': return a('write', str(input?.file_path), `${str(input?.old_string).replace(/^/gm, '- ')}\n${str(input?.new_string).replace(/^/gm, '+ ')}`)
    case 'WebFetch': return a('page', str(input?.url))
    default: return null
  }
}

/** Told to Claude when it may ask. Without it, Claude gives commands to type instead of doing the work. */
export const accessRule = (o: { system: string; home: string; folder: string | null; look: string | null }) => `

You work on the person's own computer (${o.system}, home folder ${o.home}), with real tools: a terminal, their files, web pages. ${o.folder ? `The open folder is ${o.folder}.` : 'No folder is open: use full paths, starting from the home folder.'}
When a request can be done with these tools, do it yourself. Do not hand over commands to type or files to create by hand.
${o.look ? `To try something out, start it for real. A program or a server that must stay open: powershell -NoProfile -Command 'Start-Process "…"', so it outlives the command. A terminal the person should see: powershell -NoProfile -Command 'Start-Process cmd -ArgumentList "/k …"'. A web page or a site: the browser_ tools, not a command. To see another window, take a picture of it, then Read the file it prints: powershell -NoProfile -ExecutionPolicy Bypass -File "${o.look}" -Window "part of its title" (without -Window: the whole screen, only when that is really needed). Check the result this way before you say it works, and close what you opened only for a test.
` : ''}The app shows the person each command, file or page and asks for their yes. So never ask for permission in words: use the tool. If they say no, do not look for a way around: say what was not done and what they could choose instead.
A long command can run in the background: you are called back when it ends. Agents cost a lot: only for a large task whose parts do not depend on each other.
Plain questions and texts need no tool: just answer.`
