export const VOCAB_LIMITS = {
  wordMax: 60,
  deckNameMax: 40,
  meaningMax: 300,
  contextMax: 300,
  cardsPerStudent: 1000,
  decksPerStudent: 50,
} as const

// Code-point length, matching Postgres char_length (String.length counts UTF-16 units).
export const charLength = (s: string): number => [...s].length

export const collapseSpaces = (raw: string): string => raw.normalize('NFC').replace(/\s+/g, ' ').trim()

const EDGE_PUNCTUATION = /^[\p{P}\s]+|[\p{P}\s]+$/gu

export function normalizeVocabWord(raw: string): string {
  return collapseSpaces(raw).replace(EDGE_PUNCTUATION, '')
}

export const normalizeDeckName = (raw: string): string => collapseSpaces(raw)

export function normalizeMeaning(raw: string): string | null {
  const text = raw.normalize('NFC').trim()
  return text === '' ? null : text
}

export function normalizeContextSentence(raw: string): string | null {
  const text = collapseSpaces(raw)
  return text === '' ? null : text
}

const inRange = (s: string, max: number) => charLength(s) >= 1 && charLength(s) <= max

export const isValidVocabWord = (word: string): boolean => inRange(word, VOCAB_LIMITS.wordMax)
export const isValidDeckName = (name: string): boolean => inRange(name, VOCAB_LIMITS.deckNameMax)
export const isValidMeaning = (m: string | null): boolean => m === null || inRange(m, VOCAB_LIMITS.meaningMax)
export const isValidContext = (c: string | null): boolean => c === null || inRange(c, VOCAB_LIMITS.contextMax)
