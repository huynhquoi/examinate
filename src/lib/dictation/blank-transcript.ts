import { FUNCTION_WORDS } from './dictation-function-words.ts'

export type ClozeToken =
  | { kind: 'gap'; text: string }
  | { kind: 'word'; word: string }
  | { kind: 'blank'; word: string; index: number }

export type Cloze = { tokens: ClozeToken[]; blankCount: number }

export const DEFAULT_BLANK_RATE = 0.18

const ABBREVIATIONS = ['mr', 'mrs', 'ms', 'dr', 'st', 'vs', 'etc', 'a.m', 'p.m']

const TOKEN_RE = /[A-Za-z][A-Za-z'’-]*|[^A-Za-z]+/g

const SPEAKER_TAG_RE = /^[MW]-[A-Za-z]{2,4}$/

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ABBREV_RE = new RegExp(
  `(^|[^A-Za-z])(${ABBREVIATIONS.map(escapeRegex).join('|')})\\.`,
  'gi',
)

function findProtectedPeriods(text: string): Set<number> {
  const protectedIdx = new Set<number>()

  for (const m of text.matchAll(ABBREV_RE)) {
    const leadLen = m[1]?.length ?? 0
    const abbrStart = (m.index ?? 0) + leadLen
    const abbrText = m[2]
    const span = text.slice(abbrStart, abbrStart + abbrText.length + 1)
    for (let k = 0; k < span.length; k++) {
      if (span[k] === '.') protectedIdx.add(abbrStart + k)
    }
  }

  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '.') continue
    const prev = text[i - 1]
    const next = text[i + 1]
    if (prev !== undefined && next !== undefined && /\d/.test(prev) && /\d/.test(next)) {
      protectedIdx.add(i)
    }
  }

  return protectedIdx
}

function splitSentences(text: string): string[] {
  if (text.length === 0) return []
  const protectedIdx = findProtectedPeriods(text)
  const sentences: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch !== '.' && ch !== '?' && ch !== '!') continue
    if (ch === '.' && protectedIdx.has(i)) continue
    sentences.push(text.slice(start, i + 1))
    start = i + 1
  }
  if (start < text.length) sentences.push(text.slice(start))
  return sentences
}

type RawToken = { type: 'word' | 'gap'; text: string; sentenceIndex: number }

function tokenizeSentences(sentences: string[]): RawToken[] {
  const tokens: RawToken[] = []
  sentences.forEach((sentence, sentenceIndex) => {
    for (const m of sentence.matchAll(TOKEN_RE)) {
      const text = m[0]
      const isWord = /[A-Za-z]/.test(text[0])
      tokens.push({ type: isWord ? 'word' : 'gap', text, sentenceIndex })
    }
  })
  return tokens
}

function isEligible(token: RawToken, next: RawToken | undefined): boolean {
  if (token.type !== 'word') return false
  if (token.text.length < 3) return false
  // Capitalised words are treated as proper names or sentence starts and are never blanked.
  if (/^[A-Z]/.test(token.text)) return false
  const base = token.text.toLowerCase().split(/['’]/)[0]
  if (base.length < 3 || FUNCTION_WORDS.has(base)) return false
  if (next && next.type === 'gap' && next.text.startsWith(':')) return false
  if (SPEAKER_TAG_RE.test(token.text)) return false
  return true
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max)
}

function quotaFor(eligibleCount: number, rate: number): number {
  if (eligibleCount === 0) return 0
  return clamp(Math.round(eligibleCount * rate), 1, eligibleCount)
}

function shuffle(pool: number[], rng: () => number): number[] {
  const arr = pool.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

// Adverbs ending in -ly are only blanked when there are not enough other candidates.
const isLowPriority = (word: string) => /ly$/i.test(word)

function pickIndices(pool: number[], k: number, rng: () => number, words: RawToken[]): Set<number> {
  const preferred = shuffle(pool.filter((i) => !isLowPriority(words[i].text)), rng)
  const fallback = shuffle(pool.filter((i) => isLowPriority(words[i].text)), rng)
  return new Set([...preferred, ...fallback].slice(0, k))
}

export function buildCloze(
  transcript: string,
  opts?: { rate?: number; rng?: () => number },
): Cloze {
  const rate = opts?.rate ?? DEFAULT_BLANK_RATE
  const rng = opts?.rng ?? Math.random

  const sentences = splitSentences(transcript)
  const rawTokens = tokenizeSentences(sentences)
  const eligible = rawTokens.map((t, i) => isEligible(t, rawTokens[i + 1]))

  const bySentence = new Map<number, number[]>()
  rawTokens.forEach((t, i) => {
    if (!eligible[i]) return
    const list = bySentence.get(t.sentenceIndex)
    if (list) list.push(i)
    else bySentence.set(t.sentenceIndex, [i])
  })

  const blankFlatIndices = new Set<number>()
  for (const indices of bySentence.values()) {
    const quota = quotaFor(indices.length, rate)
    if (quota === 0) continue
    for (const idx of pickIndices(indices, quota, rng, rawTokens)) blankFlatIndices.add(idx)
  }

  const tokens: ClozeToken[] = []
  let blankCount = 0
  rawTokens.forEach((t, i) => {
    if (t.type === 'gap') {
      tokens.push({ kind: 'gap', text: t.text })
      return
    }
    if (blankFlatIndices.has(i)) {
      tokens.push({ kind: 'blank', word: t.text, index: blankCount })
      blankCount++
      return
    }
    tokens.push({ kind: 'word', word: t.text })
  })

  return { tokens, blankCount }
}

export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}
