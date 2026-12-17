import { charLength, collapseSpaces, normalizeVocabWord, VOCAB_LIMITS } from '../../../lib/vocab/vocab-text.ts'

const MAX_WORDS = 4
const WORD_START = '\u0000'
const WORD_END = '\u0001'

// Returns the normalized word/phrase when a selection is short enough to be a card, else null.
export function capturableWord(selected: string): string | null {
  const word = normalizeVocabWord(selected)
  if (word === '' || charLength(word) > VOCAB_LIMITS.wordMax) return null
  return word.split(' ').length <= MAX_WORDS ? word : null
}

const TITLE_END = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Mt)\.\s*$/

function sentenceEnds(full: string): number[] {
  const ends: number[] = []
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    for (const seg of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(full)) {
      ends.push(seg.index + seg.segment.length)
    }
  } else {
    for (const m of full.matchAll(/[.!?]+["')\]”’]*\s+|\n+/g)) ends.push((m.index ?? 0) + m[0].length)
  }
  // ICU breaks after "Mr." before a capitalized name; TOEIC text is full of them, so rejoin.
  return ends.filter((e) => e < full.length && !TITLE_END.test(full.slice(Math.max(0, e - 12), e)))
}

function sentenceBounds(full: string, start: number, end: number): [number, number] {
  const last = Math.max(start, end - 1)
  let from = 0
  for (const e of sentenceEnds(full)) {
    if (e <= start) from = e
    else if (e > last) return [from, e]
  }
  return [from, full.length]
}

function windowAround(text: string, wordStart: number, wordEnd: number, max: number): string {
  if (charLength(text) <= max) return text
  const budget = max - 2
  const side = Math.max(0, Math.floor((budget - (wordEnd - wordStart)) / 2))
  let left = Math.max(0, wordStart - side)
  let right = Math.min(text.length, wordEnd + side)
  if (left === 0) right = Math.min(text.length, budget)
  if (right === text.length) left = Math.max(0, text.length - budget)
  // Snap to spaces so the window never starts or ends mid-word.
  const nextSpace = text.indexOf(' ', left)
  if (left > 0 && nextSpace >= 0) left = Math.min(wordStart, nextSpace + 1)
  const prevSpace = text.lastIndexOf(' ', right)
  if (right < text.length && prevSpace > 0) right = Math.max(wordEnd, prevSpace)
  const out = `${left > 0 ? '…' : ''}${text.slice(left, right).trim()}${right < text.length ? '…' : ''}`
  return [...out].slice(0, max).join('')
}

// The sentence of `full` holding [start, end), whitespace-collapsed and cut to the context limit.
export function sentenceAround(full: string, start: number, end: number): string {
  const [from, to] = sentenceBounds(full, start, end)
  const raw = full.slice(from, to)
  const a = Math.max(0, start - from)
  const b = Math.min(raw.length, Math.max(a, end - from))
  // Sentinels track the word through whitespace collapsing, which shifts offsets.
  const marked = collapseSpaces(raw.slice(0, a) + WORD_START + raw.slice(a, b) + WORD_END + raw.slice(b))
  const wordStart = marked.indexOf(WORD_START)
  const wordEnd = marked.indexOf(WORD_END) - 1
  const text = marked.replace(WORD_START, '').replace(WORD_END, '')
  return windowAround(text, wordStart, wordEnd, VOCAB_LIMITS.contextMax)
}
