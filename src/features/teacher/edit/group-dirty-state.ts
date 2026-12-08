import type { EditableGroup, EditableQuestion } from './edit-types'

export const normalizeText = (v: string | null | undefined): string | null =>
  v === undefined || v === null || v === '' ? null : v

const TEXT_FIELDS = [
  'question_text',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'explanation',
] as const

// Use the position of the last non-empty passage, not the count, or a later passage gets truncated.
export function visiblePassageSlots(
  passages: (string | null)[],
  opened = 0,
  max = 3,
): number {
  const lastFilled = passages.reduce((acc, p, i) => (normalizeText(p) !== null ? i : acc), -1)
  return Math.min(max, Math.max(lastFilled + 1, opened))
}

// Normalize '' to null so an untouched textarea is not dirty; the same function is used when saving.
export function normalizeQuestion(q: EditableQuestion): EditableQuestion {
  const out = { ...q }
  for (const f of TEXT_FIELDS) out[f] = normalizeText(q[f])
  return out
}

export function normalizeGroup(g: EditableGroup): EditableGroup {
  const passages = [...g.passages]
  while (passages.length > 0 && normalizeText(passages[passages.length - 1]) === null) {
    passages.pop()
  }
  return {
    ...g,
    passages,
    transcript: normalizeText(g.transcript),
    audio_url: normalizeText(g.audio_url),
    image_url: normalizeText(g.image_url),
    dictation_template: normalizeText(g.dictation_template),
    questions: g.questions.map(normalizeQuestion),
  }
}

function sameQuestion(a: EditableQuestion, b: EditableQuestion): boolean {
  if (a.correct_answer !== b.correct_answer) return false
  return TEXT_FIELDS.every((f) => a[f] === b[f])
}

export function changedQuestionIds(original: EditableGroup, draft: EditableGroup): string[] {
  const before = new Map(normalizeGroup(original).questions.map((q) => [q.id, q]))
  return normalizeGroup(draft)
    .questions.filter((q) => {
      const prev = before.get(q.id)
      return prev === undefined || !sameQuestion(prev, q)
    })
    .map((q) => q.id)
}

export function answerChanged(original: EditableGroup, draft: EditableGroup): boolean {
  const before = new Map(original.questions.map((q) => [q.id, q.correct_answer]))
  return draft.questions.some((q) => before.get(q.id) !== q.correct_answer)
}

export function isGroupDirty(original: EditableGroup, draft: EditableGroup): boolean {
  const a = normalizeGroup(original)
  const b = normalizeGroup(draft)

  if (a.audio_url !== b.audio_url) return true
  if (a.audio_duration_seconds !== b.audio_duration_seconds) return true
  if (a.image_url !== b.image_url) return true
  if (a.transcript !== b.transcript) return true
  if (a.dictation_template !== b.dictation_template) return true
  if (a.passages.length !== b.passages.length) return true
  if (a.passages.some((p, i) => normalizeText(p) !== normalizeText(b.passages[i]))) return true

  return changedQuestionIds(original, draft).length > 0
}
