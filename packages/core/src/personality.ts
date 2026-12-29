export interface Personality {
  id: string; name: string
  tone: 'neutral' | 'warm' | 'direct' | 'enthusiastic'
  detail: 'brief' | 'normal' | 'thorough'
  style: 'plain' | 'technical' | 'literary'
  humor: 'none' | 'light' | 'playful'
  formality: 'casual' | 'standard' | 'formal'
  initiative: 'low' | 'medium' | 'high'
  format: 'auto' | 'prose' | 'lists'
  rules: string[]
}
export const DEFAULT_PERSONALITY: Personality = { id: 'default', name: 'Nexus', tone: 'neutral', detail: 'normal', style: 'plain', humor: 'light', formality: 'standard', initiative: 'medium', format: 'auto', rules: [] }
export const PERSONALITY_OPTIONS = {
  tone: ['neutral', 'warm', 'direct', 'enthusiastic'], detail: ['brief', 'normal', 'thorough'], style: ['plain', 'technical', 'literary'],
  humor: ['none', 'light', 'playful'], formality: ['casual', 'standard', 'formal'], initiative: ['low', 'medium', 'high'], format: ['auto', 'prose', 'lists']
} as const

const SAY: Record<string, Record<string, string>> = {
  tone: { neutral: 'Keep an even, calm tone.', warm: 'Be warm and encouraging.', direct: 'Be direct and get to the point.', enthusiastic: 'Be energetic.' },
  detail: { brief: 'Keep answers brief.', normal: 'Match the length of the answer to the question.', thorough: 'Give thorough answers.' },
  style: { plain: 'Use plain, everyday words.', technical: 'Use precise technical vocabulary.', literary: 'Write with a careful, literary style.' },
  humor: { none: 'Do not joke.', light: 'A light touch of humour is fine when it fits.', playful: 'Be playful.' },
  formality: { casual: 'Speak casually (in French, use "tu").', standard: '', formal: 'Speak formally (in French, use "vous").' },
  initiative: { low: 'Do only what is asked.', medium: 'Mention an important point the person may have missed.', high: 'Suggest next steps and better options on your own.' },
  format: { auto: '', prose: 'Prefer paragraphs to lists.', lists: 'Prefer short lists.' }
}
/** Instructions sent along with a message. They steer the answer; they do not change the model itself. */
export function personalityPrompt(p: Personality): string {
  const lines = [`Your name in this app is ${p.name.trim() || 'Nexus'}. If asked, say truthfully which AI model you are.`,
    ...(Object.keys(PERSONALITY_OPTIONS) as (keyof typeof PERSONALITY_OPTIONS)[]).map(k => SAY[k]![p[k]] ?? ''),
    'Answer in the language of the person, in Markdown.'].filter(Boolean)
  const rules = p.rules.map(r => r.trim()).filter(Boolean)
  return lines.join('\n') + (rules.length ? `\n\nPersonal rules:\n${rules.map(r => `- ${r}`).join('\n')}` : '')
}
