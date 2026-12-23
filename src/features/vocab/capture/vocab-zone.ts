import type { VocabSource } from '../vocab-types'

export type VocabZoneSource = { kind: 'practice' | 'dictation'; examId: string; groupId: string }

const ZONE = 'data-vocab-zone'
const QUESTION = 'data-vocab-question'
const UI = 'data-vocab-ui'

// Inert unless the capture provider is mounted (student shell only); teacher pages reuse these components.
export function vocabZoneProps(source: VocabZoneSource | null): Record<string, string> {
  if (source === null) return {}
  return { [ZONE]: source.kind, 'data-vocab-exam': source.examId, 'data-vocab-group': source.groupId }
}

export const vocabQuestionProps = (questionId: string) => ({ [QUESTION]: questionId })

// Marks the exact text block for the context sentence, so labels around it (A/B, "đúng") stay out.
export const vocabBlockProps = { 'data-vocab-block': '' }

export const vocabUiProps = { [UI]: '' }

export const BLOCK_SELECTOR = '[data-vocab-block], p, li, td, div'

export function isVocabUiTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${UI}]`) !== null
}

export const elementOf = (node: Node): Element | null =>
  node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement

export function readVocabSource(node: Node): { zone: HTMLElement; source: VocabSource } | null {
  const el = elementOf(node)
  const zone = el?.closest<HTMLElement>(`[${ZONE}]`)
  if (!el || !zone) return null
  const { vocabZone, vocabExam, vocabGroup } = zone.dataset
  if (!vocabExam || !vocabGroup) return null
  if (vocabZone === 'dictation') return { zone, source: { kind: 'dictation', examId: vocabExam, groupId: vocabGroup } }
  if (vocabZone !== 'practice') return null
  const question = el.closest<HTMLElement>(`[${QUESTION}]`)
  const questionId = question && zone.contains(question) ? (question.dataset.vocabQuestion ?? null) : null
  return { zone, source: { kind: 'practice', examId: vocabExam, groupId: vocabGroup, questionId } }
}
