import type { News } from './api.ts'

/** Newest first. Written for people, shown once after an update. Add an entry with every version. */
export const CHANGES: News[] = [
  { version: '0.3.0', items: [
    ['A panel on the right shows where Claude works, the skills and connectors it uses, and everything it made.', 'Un panneau à droite montre où Claude travaille, les skills et connecteurs qu’il utilise, et tout ce qu’il a produit.'],
    ['Claude Code can use your own skills and connectors, once you allow them.', 'Claude Code peut utiliser tes skills et tes connecteurs, quand tu les autorises.'],
    ['In a project, Claude Code can create files in the folder you choose, and only there.', 'Dans un projet, Claude Code peut créer des fichiers dans le dossier que tu choisis, et seulement là.'],
    ['Glass on every surface, and a rounded frame behind text, so it stays readable on a wallpaper.', 'Du verre sur toutes les surfaces, et un cadre arrondi derrière le texte, lisible même sur un fond d’écran.'],
    ['NEXUS offers updates when it starts, installs them and tells you what is new.', 'NEXUS propose les mises à jour au lancement, les installe et t’explique les nouveautés.']
  ] },
  { version: '0.2.1', items: [['NEXUS opens over the whole screen. F11 hides the task bar.', 'NEXUS s’ouvre sur tout l’écran. F11 cache la barre des tâches.']] },
  { version: '0.2.0', items: [
    ['Your buddy: a Minecraft character that acts out what your AI is doing.', 'Ton buddy : un personnage Minecraft qui joue ce que fait ton IA.'],
    ['Second colour, scenery, new themes and much more in Studio.', 'Couleur secondaire, décors, nouveaux thèmes et bien plus dans Studio.'],
    ['Your Claude plan next to your name.', 'Ton abonnement Claude à côté de ton nom.']
  ] }
]
const parts = (v: string) => v.split('.').map(Number)
export const newer = (a: string, b: string) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false }
/** What changed since `from`, up to `to`. */
export const changesSince = (from: string, to: string) => CHANGES.filter(c => newer(c.version, from) && !newer(c.version, to))
