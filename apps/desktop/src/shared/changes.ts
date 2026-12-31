import type { News } from './api.ts'

/** Newest first. Written for people, shown once after an update. Add an entry with every version. */
export const CHANGES: News[] = [
  { version: '1.0.0', items: [
    ['Your buddy grows with your work. It earns armour, elytra to fly, an ender pearl to teleport, a parrot and more. What you already did counts: open its chest in Settings, Buddy.', 'Ton buddy évolue avec ton travail. Il gagne des armures, des élytres pour voler, une perle pour se téléporter, un perroquet et d’autres objets. Ce que tu as déjà fait compte : ouvre son coffre dans Réglages, Buddy.'],
    ['It goes out on the desktop when you leave NEXUS. It walks on your windows, comes to say when Claude is done or needs you, and tells you where the work is when you click it.', 'Il sort sur le bureau quand tu quittes NEXUS des yeux. Il marche sur tes fenêtres, vient te dire quand Claude a fini ou a besoin de toi, et te dit où en est le travail quand tu cliques dessus.'],
    ['Quick bar: Ctrl + Alt + N asks a question from anywhere, over your other programs. It can show your screen to Claude.', 'Bulle rapide : Ctrl + Alt + N pose une question depuis n’importe où, par-dessus tes autres logiciels. Elle peut montrer ton écran à Claude.'],
    ['Speak instead of typing: the microphone, or Ctrl + D. Your voice stays on this PC and uses no credits.', 'Parle au lieu d’écrire : le micro, ou Ctrl + D. Ta voix reste sur ce PC et n’utilise aucun crédit.'],
    ['Month in review: your projects, your hours, your numbers, and a picture to share. It opens by itself at the start of each month.', 'Bilan du mois : tes projets, tes heures, tes chiffres, et une image à partager. Il s’ouvre tout seul au début de chaque mois.']
  ] },
  { version: '0.9.0', items: [
    ['Claude remembers: it keeps what it learns for next time, and shares its notes with Claude Code. You can turn this off in Settings.', 'Claude se souvient : il garde ce qu’il apprend pour la prochaine fois, et partage ses notes avec Claude Code. Tu peux couper ça dans Réglages.'],
    ['Claude has its own browser. It opens a page, reads it, clicks, writes and looks at it, on a phone size too. It asks for each new site, and you type your passwords yourself.', 'Claude a son propre navigateur. Il ouvre une page, la lit, clique, écrit et la regarde, même en taille téléphone. Il demande pour chaque nouveau site, et c’est toi qui tapes tes mots de passe.'],
    ['For a big task, you see its steps and where it is.', 'Pour un gros travail, tu vois ses étapes et où il en est.'],
    ['A long command can run in the background: Claude goes on by itself when it ends.', 'Une longue commande peut tourner en arrière-plan : Claude reprend tout seul quand elle finit.'],
    ['Claude can share a large task between several agents.', 'Claude peut partager un très gros travail entre plusieurs agents.']
  ] },
  { version: '0.8.2', items: [
    ['Claude checks its own work better: it looks for the real cause, for the same mistake elsewhere, and tries to break what it just changed.', 'Claude vérifie mieux son travail : il cherche la vraie cause, la même erreur ailleurs, et essaie de casser ce qu’il vient de changer.'],
    ['Each conversation starts lighter: the terminal is described once, and connectors only when they are needed.', 'Chaque discussion démarre plus légère : le terminal n’est décrit qu’une fois, et les connecteurs seulement quand ils servent.']
  ] },
  { version: '0.8.1', items: [
    ['Claude can now do things on your PC itself: run commands, open programs, read and write files. It shows you exactly what and waits for your yes.', 'Claude peut maintenant agir lui-même sur ton PC : lancer des commandes, ouvrir des logiciels, lire et écrire des fichiers. Il te montre quoi exactement et attend ton accord.'],
    ['It can look at the window it opened, to check that its work really runs.', 'Il peut regarder la fenêtre qu’il a ouverte, pour vérifier que son travail marche vraiment.'],
    ['You can write while Claude works: Ctrl+Enter sends the message, and Claude reads it without stopping.', 'Tu peux écrire pendant que Claude travaille : Ctrl+Entrée envoie le message, et Claude le lit sans s’arrêter.'],
    ['Several / commands fit in one message, even in the middle of a sentence.', 'Plusieurs commandes / tiennent dans un même message, même au milieu d’une phrase.'],
    ['Link has its place in NEXUS: the pixel office, tasks, messages, memory and your account.', 'Link a sa place dans NEXUS : le bureau en pixels, les tâches, les messages, la mémoire et ton compte.']
  ] },
  { version: '0.8.0', items: [
    ['New model menu: the newest Claude first, arrows to go back to an older version, and the effort just below.', 'Nouveau menu des modèles : les derniers Claude en premier, des flèches pour prendre une ancienne version, et l’effort juste en dessous.'],
    ['Change the subject and NEXUS opens another conversation by itself. You can turn this off in Settings.', 'Tu parles d’autre chose ? NEXUS ouvre tout seul une autre discussion. Ça se coupe dans Réglages.'],
    ['Integrations is now a place to look for skills, plugins and connectors, and to add them in one click. Signing in to Claude has its own page.', 'Intégrations sert maintenant à chercher des skills, des plugins et des connecteurs, et à les ajouter d’un clic. La connexion à Claude a sa propre page.'],
    ['Claude can search the web, read PDFs, and shows what it thought and did.', 'Claude peut chercher sur le web, lire des PDF, et montre ce qu’il a pensé et fait.'],
    ['Edit a message you sent, continue in a copy, open a temporary conversation, preview a page without leaving NEXUS.', 'Modifie un message envoyé, continue dans une copie, ouvre une discussion temporaire, vois l’aperçu d’une page sans quitter NEXUS.'],
    ['Your plan is found by itself.', 'Ton abonnement est trouvé tout seul.']
  ] },
  { version: '0.7.1', items: [
    ['A Claude Code conversation you deleted stays deleted, even after “Erase everything”.', 'Une discussion de Claude Code que tu as supprimée ne revient plus, même après « Tout effacer ».'],
    ['A message that starts with /, like “/copy this file…”, now reaches Claude.', 'Un message qui commence par /, comme « /copy ce fichier… », arrive maintenant à Claude.'],
    ['The message box waits while Prompt OP rewrites, so nothing you type is lost.', 'La boîte de message attend pendant que Prompt OP réécrit : rien de ce que tu tapes ne se perd.'],
    ['In a long conversation, the last exchange is never forgotten.', 'Dans une longue discussion, le dernier échange n’est jamais oublié.'],
    ['After a Ctrl+K search, you can type again straight away.', 'Après une recherche Ctrl+K, tu peux retaper tout de suite.']
  ] },
  { version: '0.7.0', items: [
    ['Type / to call a command: change model, compact a conversation, review code… /color opens a colour wheel and puts the code in your message.', 'Tape / pour appeler une commande : changer de modèle, compacter une discussion, relire du code… /color ouvre une roue des couleurs et met le code dans ton message.'],
    ['Prompt OP is now written by Claude Haiku, which knows what you were talking about and loses none of your requests. It costs very little; the old engine is still in Settings.', 'Prompt OP est maintenant écrit par Claude Haiku, qui sait de quoi vous parliez et ne perd aucune demande. Ça coûte très peu ; l’ancien moteur reste dans Réglages.'],
    ['Claude can ask you questions before it works: you answer with one click.', 'Claude peut te poser des questions avant de travailler : tu réponds d’un clic.'],
    ['Concise mode: short answers with everything useful, to save your plan. Each answer shows the tokens it used.', 'Mode concis : des réponses courtes avec toutes les infos utiles, pour économiser ton forfait. Chaque réponse montre ses tokens.'],
    ['Ctrl+K searches conversations, pages and commands.', 'Ctrl+K cherche dans les discussions, les pages et les commandes.'],
    ['Conversations have real names, and the ones from Claude Code arrive with their own title and date.', 'Les discussions ont de vrais noms, et celles de Claude Code arrivent avec leur titre et leur date.']
  ] },
  { version: '0.6.2', items: [
    ['Automatic updates are now connected to the NEXUS GitHub repository.', 'Les mises à jour automatiques sont maintenant reliées au dépôt GitHub de NEXUS.']
  ] },
  { version: '0.6.1', items: [
    ['Connect Claude Code from NEXUS with a guided sign-in, without typing the command yourself.', 'Connecte Claude Code depuis NEXUS avec une connexion guidée, sans saisir toi-même la commande.']
  ] },
  { version: '0.6.0', items: [
    ['Sort your conversations into categories: drag one onto a category, or use the label button.', 'Range tes discussions par catégories : glisse-les dessus, ou utilise le bouton étiquette.'],
    ['A button next to your message chooses where the AI works: no folder, a folder of this PC, or Claude’s cloud.', 'Un bouton près du message choisit où l’IA travaille : aucun dossier, un dossier du PC, ou le cloud de Claude.'],
    ['The hidden scene uses the black hole of the home page, and leads somewhere far more colourful.', 'La scène cachée utilise le trou noir de l’accueil, et mène dans un endroit bien plus coloré.']
  ] },
  { version: '0.5.0', items: [
    ['Each model now shows its version, and older Claude models can be picked by hand.', 'Chaque modèle affiche sa version, et tu peux choisir à la main les anciens modèles Claude.'],
    ['The same button opens and closes a side panel.', 'Le même bouton ouvre et ferme un panneau latéral.'],
    ['Your buddy would rather stay away from the black hole. There is something hidden there.', 'Ton buddy préfère rester loin du trou noir. Quelque chose y est caché.']
  ] },
  { version: '0.4.0', items: [
    ['The black hole bends your wallpaper: the picture curves round it and folds into a ring of light.', 'Le trou noir déforme ton fond d’écran : l’image se courbe autour de lui et se replie en anneau de lumière.'],
    ['Wallpaper blur and brightness, in Settings, Studio. Hold a slider and the page steps aside to show the result.', 'Flou et luminosité du fond d’écran, dans Réglages, Studio. Garde un curseur appuyé : la page s’efface pour montrer le résultat.'],
    ['The left bar is gone. Its pages open from the gear, next to your name.', 'La barre de gauche a disparu. Ses pages s’ouvrent depuis l’engrenage, à côté de ton nom.'],
    ['Your buddy climbs walls and message bubbles, hangs from edges, talks now and then, and no longer stands on air.', 'Ton buddy grimpe aux bords et aux bulles, se pend, parle de temps en temps, et ne flotte plus.'],
    ['Drop-down lists in the NEXUS look, and new animations everywhere.', 'Des menus déroulants au style de NEXUS, et de nouvelles animations partout.']
  ] },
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
