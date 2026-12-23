export type HighlightPart = { text: string; match: boolean }

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Whole-word matches first ("art" must not light up "party"); a partial-word card falls back to substrings.
function matchesOf(sentence: string, word: string): RegExpMatchArray[] {
  const escaped = escapeRegExp(word)
  const whole = [...sentence.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'))]
  return whole.length > 0 ? whole : [...sentence.matchAll(new RegExp(escaped, 'giu'))]
}

// Splits a context sentence into plain/matched parts; every occurrence of the word, case-insensitive.
export function highlightWord(sentence: string, word: string): HighlightPart[] {
  if (word.trim() === '') return [{ text: sentence, match: false }]
  const parts: HighlightPart[] = []
  let cursor = 0
  for (const m of matchesOf(sentence, word.trim())) {
    const at = m.index ?? 0
    if (at > cursor) parts.push({ text: sentence.slice(cursor, at), match: false })
    parts.push({ text: m[0], match: true })
    cursor = at + m[0].length
  }
  if (cursor < sentence.length) parts.push({ text: sentence.slice(cursor), match: false })
  return parts.length > 0 ? parts : [{ text: sentence, match: false }]
}
