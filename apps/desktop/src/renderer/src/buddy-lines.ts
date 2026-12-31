import type { Moment } from '@nexus/buddy'

type Lines = [en: string, fr: string][]
/** What the buddy says. Fixed lines: nothing is read, sent or generated. */
const LINES: Record<Moment, Lines> = {
  hello: [['Back at it!', 'Me revoilà !'], ['Hey, you.', 'Ah, te voilà.'], ['Ready when you are.', 'Prêt quand tu veux.']],
  idle: [['Got something for me?', 'T’as un truc pour moi ?'], ['This wallpaper is not bad at all.', 'Pas mal, la déco.'], ['I counted the pixels. All there.', 'J’ai compté les pixels. Tout y est.'], ['Someone should dust this bar.', 'Faudrait dépoussiérer cette barre.'], ['Water break?', 'Tu bois un coup d’eau ?'], ['Do not fall in the hole.', 'Tombe pas dans le trou.'], ['I would kill for a crafting table.', 'Il me manque une table de craft.'], ['La la la…', 'La la la…'], ['Drop a file here, I will carry it.', 'Lâche un fichier ici, je le porte.'], ['Prompt OP makes it shine.', 'Un coup de Prompt OP et ça brille.']],
  poked: [['Hey!', 'Hé !'], ['Yes?', 'Ouais ?'], ['That tickles.', 'Ça chatouille.'], ['At your service.', 'À ton service.'], ['Boop yourself.', 'Boop toi-même.']],
  'tired-of-pokes': [['OK, enough!', 'Bon, stop !'], ['I can do that too, look.', 'Moi aussi je sais faire, regarde.'], ['Is this your job?', 'C’est ton métier ?']],
  held: [['Put me down!', 'Pose-moi !'], ['Whoa, whoa!', 'Oh là, oh là !'], ['I can see my house from here.', 'Je vois ma maison d’ici.']],
  thrown: [['Ouch.', 'Aïe.'], ['Ten out of ten, that landing.', 'Dix sur dix, l’atterrissage.'], ['I meant to do that.', 'C’était voulu.']],
  hang: [['Nnngh…', 'Hnnng…'], ['Do not look down.', 'Regarde pas en bas.'], ['One… two…', 'Un… deux…'], ['Slippery, this edge.', 'Ça glisse, ce bord.']],
  top: [['Made it!', 'Et hop !'], ['Easy.', 'Facile.'], ['Nice view.', 'Jolie vue.']],
  wall: [['You can see everything from here.', 'On voit tout d’ici.'], ['Who needs a ladder?', 'Pas besoin d’échelle.'], ['Just a breather.', 'Je souffle deux secondes.']],
  slide: [['Wheee!', 'Wouhouuu !'], ['Down we go.', 'Et on descend.']],
  knock: [['Knock knock. Anyone?', 'Toc toc. Y’a quelqu’un ?'], ['It is glass. I checked.', 'C’est du verre. J’ai vérifié.']],
  pushup: [['Ninety-eight… ninety-nine…', 'Quatre-vingt-dix-huit…'], ['Leg day tomorrow.', 'Demain, les jambes.']],
  yawn: [['Yaaawn…', 'Aaaah… dodo.'], ['Five more minutes.', 'Encore cinq minutes.']],
  wake: [['I was not sleeping!', 'Je dormais pas !'], ['Mmh? What?', 'Hein ? Quoi ?']],
  think: [['Hmm, let me see.', 'Hmm, voyons voir.'], ['Good question.', 'Bonne question.']],
  write: [['I am on it.', 'Je m’en occupe.'], ['Tap tap tap.', 'Tap tap tap.']],
  fly: [['Wings on!', 'Je déploie les ailes !'], ['See you up there.', 'On se retrouve là-haut.']],
  pearl: [['Blink and you miss me.', 'Hop, je suis déjà là.'], ['Ouch, my ankles.', 'Aïe, mes chevilles.']],
  mine: [['Diamonds, maybe?', 'Des diamants, peut-être ?'], ['Never dig straight down.', 'Jamais tout droit vers le bas.']],
  fish: [['Shh, it is biting.', 'Chut, ça mord.'], ['I am fishing for bugs.', 'Je pêche des bugs.']],
  slash: [['Take that, creeper!', 'Prends ça, creeper !'], ['Training never stops.', 'Toujours à l’entraînement.']],
  revive: [['Not today!', 'Pas aujourd’hui !'], ['One more try.', 'On retente.']],
  happy: [['Done!', 'C’est prêt !'], ['There you go.', 'Et voilà.'], ['We make a good team.', 'On fait une bonne équipe.']],
  sad: [['Ouch, that broke.', 'Aïe, ça a cassé.'], ['Not my fault. Well…', 'C’est pas moi. Enfin…']]
}
const last: Partial<Record<Moment, number>> = {}
export function lineFor(m: Moment, lang: 'fr' | 'en', name: string): string {
  const all: Lines = [...LINES[m]], hour = new Date().getHours()
  if (m === 'hello' && name) all.push([`Hey ${name}!`, `Salut ${name} !`], [`Good to see you, ${name}.`, `Content de te voir, ${name}.`])
  if ((m === 'idle' || m === 'hello') && (hour >= 23 || hour < 5)) all.push(['It is late, you know.', 'Il est tard, hein.'], ['Night shift again?', 'Encore une nuit blanche ?'])
  let i = Math.floor(Math.random() * all.length); if (i === last[m]) i = (i + 1) % all.length; last[m] = i // never the same twice in a row
  return all[i]![lang === 'fr' ? 1 : 0]
}
