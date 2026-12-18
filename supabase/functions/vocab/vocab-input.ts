import { UUID_RE } from '../_shared/http.ts'
import {
  charLength,
  collapseSpaces,
  isValidContext,
  isValidDeckName,
  isValidMeaning,
  isValidVocabWord,
  normalizeContextSentence,
  normalizeDeckName,
  normalizeMeaning,
  normalizeVocabWord,
  VOCAB_LIMITS,
} from '../../../src/lib/vocab/vocab-text.ts'

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value })
const bad = (message: string): Parsed<never> => ({ ok: false, message })

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)
const absent = (v: unknown) => v === undefined || v === null

export function parseWord(raw: unknown): Parsed<string> {
  if (typeof raw !== 'string') return bad('Thiếu từ cần lưu.')
  const word = normalizeVocabWord(raw)
  return isValidVocabWord(word) ? ok(word) : bad(`Từ phải dài 1–${VOCAB_LIMITS.wordMax} ký tự.`)
}

export function parseDeckName(raw: unknown): Parsed<string> {
  if (typeof raw !== 'string') return bad('Thiếu tên bộ từ.')
  const name = normalizeDeckName(raw)
  return isValidDeckName(name) ? ok(name) : bad(`Tên bộ phải dài 1–${VOCAB_LIMITS.deckNameMax} ký tự.`)
}

export function parseMeaning(raw: unknown): Parsed<string | null> {
  if (absent(raw)) return ok(null)
  if (typeof raw !== 'string') return bad('Nghĩa không hợp lệ.')
  const meaning = normalizeMeaning(raw)
  return isValidMeaning(meaning) ? ok(meaning) : bad(`Nghĩa tối đa ${VOCAB_LIMITS.meaningMax} ký tự.`)
}

export function parseContext(raw: unknown): Parsed<string | null> {
  if (absent(raw)) return ok(null)
  if (typeof raw !== 'string') return bad('Câu ngữ cảnh không hợp lệ.')
  const sentence = normalizeContextSentence(raw)
  return isValidContext(sentence) ? ok(sentence) : bad(`Câu ngữ cảnh tối đa ${VOCAB_LIMITS.contextMax} ký tự.`)
}

// deckId for assignment: UUID, or null/absent = uncategorized.
export function parseDeckId(raw: unknown): Parsed<string | null> {
  if (absent(raw)) return ok(null)
  return isUuid(raw) ? ok(raw) : bad('deckId không hợp lệ.')
}

export type DeckFilter = { kind: 'all' } | { kind: 'uncategorized' } | { kind: 'deck'; deckId: string }

export function parseDeckFilter(raw: unknown): Parsed<DeckFilter> {
  if (absent(raw)) return ok({ kind: 'all' })
  if (raw === 'uncategorized') return ok({ kind: 'uncategorized' })
  return isUuid(raw) ? ok({ kind: 'deck', deckId: raw }) : bad('deck không hợp lệ.')
}

export type CardSource = {
  source_kind: 'practice' | 'dictation' | 'manual'
  exam_id: string | null
  group_id: string | null
  question_id: string | null
}

export function parseSource(body: Record<string, unknown>): Parsed<CardSource> {
  const { sourceKind, examId, groupId, questionId } = body
  for (const id of [examId, groupId, questionId]) {
    if (!absent(id) && !isUuid(id)) return bad('Mã nguồn (đề/đoạn/câu) không hợp lệ.')
  }
  const ids = {
    exam_id: (examId as string | undefined) ?? null,
    group_id: (groupId as string | undefined) ?? null,
    question_id: (questionId as string | undefined) ?? null,
  }
  if (sourceKind === 'manual') {
    if (ids.exam_id || ids.group_id || ids.question_id) return bad('Thẻ thêm tay không có nguồn đề.')
    return ok({ source_kind: 'manual', ...ids })
  }
  if (sourceKind !== 'practice' && sourceKind !== 'dictation') return bad('sourceKind không hợp lệ.')
  if (!ids.exam_id || !ids.group_id) return bad('Thiếu examId hoặc groupId của nguồn.')
  if (sourceKind === 'dictation' && ids.question_id) return bad('Nguồn nghe điền từ không có questionId.')
  return ok({ source_kind: sourceKind, ...ids })
}

export function parseRating(raw: unknown): Parsed<1 | 2 | 3 | 4> {
  return raw === 1 || raw === 2 || raw === 3 || raw === 4 ? ok(raw) : bad('rating phải là số nguyên 1–4.')
}

export function parseReps(raw: unknown): Parsed<number> {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? ok(raw) : bad('reps phải là số nguyên ≥ 0.')
}

export function parsePage(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : 1
}

export function parseQuery(raw: unknown): Parsed<string | null> {
  if (absent(raw)) return ok(null)
  if (typeof raw !== 'string') return bad('q không hợp lệ.')
  const q = collapseSpaces(raw)
  if (charLength(q) > VOCAB_LIMITS.wordMax) return bad(`Từ khoá tối đa ${VOCAB_LIMITS.wordMax} ký tự.`)
  return ok(q === '' ? null : q)
}

// LIKE wildcards escaped; PostgREST rewrites `*` to `%`, so it becomes `_` (still matches a literal `*`).
export const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, '_')
