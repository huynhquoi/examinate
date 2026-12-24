import type { Cloze } from './blank-transcript.ts'

export type MarkedToken =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; word: string; index: number }

export function parseMarkedText(markedText: string): MarkedToken[] {
  const tokens: MarkedToken[] = []
  let buffer = ''
  let index = 0
  let i = 0

  while (i < markedText.length) {
    if (markedText[i] !== '[') {
      buffer += markedText[i]
      i++
      continue
    }
    const end = markedText.indexOf(']', i + 1)
    if (end === -1) {
      buffer += markedText.slice(i)
      break
    }
    if (buffer.length > 0) {
      tokens.push({ kind: 'text', text: buffer })
      buffer = ''
    }
    tokens.push({ kind: 'blank', word: markedText.slice(i + 1, end), index })
    index++
    i = end + 1
  }

  if (buffer.length > 0) tokens.push({ kind: 'text', text: buffer })
  return tokens
}

export function clozeToMarkedText(cloze: Cloze): string {
  return cloze.tokens
    .map((t) => (t.kind === 'blank' ? `[${t.word}]` : t.kind === 'gap' ? t.text : t.word))
    .join('')
}

export function maskMarkedText(markedText: string): string {
  return parseMarkedText(markedText)
    .map((t) => (t.kind === 'blank' ? '[]' : t.text))
    .join('')
}

export function stripMarks(template: string): string {
  return template.replace(/[[\]]/g, '')
}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim()

export function templateMatchesTranscript(template: string, transcript: string): boolean {
  return collapse(stripMarks(template)) === collapse(transcript)
}

export function countMarks(template: string): number {
  return parseMarkedText(template).filter((t) => t.kind === 'blank').length
}

export function validateTemplate(template: string): string[] {
  const issues: string[] = []
  let depth = 0

  for (const ch of template) {
    if (ch === '[') {
      depth++
      if (depth > 1) {
        issues.push('Ngoặc lồng nhau — không được mở "[" thứ hai trước khi đóng "]" của ô trước.')
      }
    } else if (ch === ']') {
      if (depth === 0) issues.push('Có dấu "]" không có "[" mở tương ứng trước đó.')
      else depth--
    }
  }
  if (depth > 0) issues.push('Thiếu dấu "]" đóng — số "[" và "]" không khớp nhau.')

  for (const token of parseMarkedText(template)) {
    if (token.kind === 'blank' && token.word.trim() === '') {
      issues.push('Có ô "[ ]" rỗng — xoá cặp ngoặc đó hoặc điền từ vào bên trong.')
    }
  }

  return [...new Set(issues)]
}
