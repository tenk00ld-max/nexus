export type Lang = 'fr' | 'en'

const FR = /(?<![\p{L}])(le|la|les|des|un|une|et|est|je|tu|il|elle|nous|vous|dans|pour|avec|sur|que|qui|ce|cette|mon|ma|mes|du|au|aux|pas|ne|moi|quelle?|bonjour|merci)(?![\p{L}])|[àâçéèêëîïôûùœ]|(?<![\p{L}])[ldjmnsc]['’]/giu
const EN = /(?<![\p{L}])(the|a|an|and|is|are|i|you|it|we|in|for|with|on|that|this|which|my|of|to|not|do|me|what|how|please|thanks|hello)(?![\p{L}])/giu

export function detectLanguage(text: string): Lang {
  const sample = text.slice(0, 5000)
  return (sample.match(FR)?.length ?? 0) > (sample.match(EN)?.length ?? 0) ? 'fr' : 'en'
}

/** Whole-word matcher that understands accents, unlike \b. */
export const words = (alternatives: string, flags = 'iu') =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, flags)
