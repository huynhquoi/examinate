import type { NoteContent } from './notebook-types'

const BLOCKS = new Set(['paragraph', 'listItem', 'bulletList', 'orderedList', 'hardBreak'])

function collect(node: NoteContent): string {
  const text = (node.text ?? '') + (node.content ?? []).map(collect).join('')
  return node.type !== undefined && BLOCKS.has(node.type) ? `${text} ` : text
}

export function notePlainText(content: NoteContent): string {
  return collect(content).replace(/\s+/g, ' ').trim()
}

export function noteExcerpt(content: NoteContent, max = 120): string {
  const chars = Array.from(notePlainText(content))
  return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('').trimEnd()}…`
}
