import type { PostgrestError, SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { FSRS_COLUMNS, type FsrsRow } from './fsrs-scheduler.ts'
import { escapeLike } from './vocab-input.ts'

export const CARD_COLUMNS =
  'id, word, meaning, context_sentence, deck_id, source_kind, exam_id, group_id, question_id, due_at, state, reps, scheduled_days, difficulty, created_at, exams(title, is_disabled)'

export type CardRow = {
  id: string
  word: string
  meaning: string | null
  context_sentence: string | null
  deck_id: string | null
  source_kind: 'practice' | 'dictation' | 'manual' | 'book'
  exam_id: string | null
  group_id: string | null
  question_id: string | null
  due_at: string
  state: number
  reps: number
  scheduled_days: number
  difficulty: number
  created_at: string
  exams: { title: string; is_disabled: boolean } | null
}

export type CardStatus = 'due' | 'learning' | 'remembered'

// Mutually exclusive: due wins; otherwise state 2 (Review) is remembered, everything else is still being learned.
export const statusOf = (row: Pick<CardRow, 'due_at' | 'state'>, now: Date): CardStatus =>
  Date.parse(row.due_at) <= now.getTime() ? 'due' : row.state === 2 ? 'remembered' : 'learning'

export function toCardDto(row: CardRow, now: Date = new Date()) {
  return {
    id: row.id,
    word: row.word,
    meaning: row.meaning,
    contextSentence: row.context_sentence,
    deckId: row.deck_id,
    sourceKind: row.source_kind,
    examId: row.exam_id,
    examTitle: row.exams?.title ?? null,
    examHidden: row.exams?.is_disabled ?? false,
    groupId: row.group_id,
    questionId: row.question_id,
    dueAt: row.due_at,
    state: row.state,
    reps: row.reps,
    scheduledDays: row.scheduled_days,
    difficulty: row.difficulty,
    status: statusOf(row, now),
    createdAt: row.created_at,
  }
}

export const badRequest = (message: string) => json({ error: 'bad_request', message }, 400)

export const serverError = (where: string, error: { code?: string } | null) => {
  console.error(`vocab/${where}: loi ${error?.code ?? '?'}`)
  return json({ error: 'server_error' }, 500)
}

// Same key as the per-student word index: lower(btrim(word)).
export const wordKey = (word: string) => word.trim().toLowerCase()

export async function findCardByWord(admin: SupabaseClient, studentId: string, word: string) {
  const { data, error } = await admin
    .from('vocab_cards')
    .select(`id, word, deck_id, source_kind, ${FSRS_COLUMNS}`)
    .eq('student_id', studentId)
    .ilike('word', escapeLike(word))
    .limit(50)
  // ilike narrows candidates (a `*` becomes `_`); the exact case-insensitive match picks the card.
  const rows = (data ?? []) as unknown as (FsrsRow & Pick<CardRow, 'word' | 'deck_id' | 'source_kind'>)[]
  return { card: rows.find((r) => wordKey(r.word) === wordKey(word)) ?? null, error }
}

// 23505 on the per-student word index: point the client at the existing card (may sit in another deck).
async function duplicateWord(admin: SupabaseClient, studentId: string, word: string): Promise<Response> {
  const { card } = await findCardByWord(admin, studentId, word)
  if (card?.source_kind === 'book' && card.deck_id === null) {
    return json(
      { error: 'duplicate_word', message: `Từ "${word}" bạn đã học trong sổ có sẵn.`, cardId: null },
      409,
    )
  }
  return json({ error: 'duplicate_word', message: `Từ "${word}" đã có trong sổ từ.`, cardId: card?.id ?? null }, 409)
}

// No editable card matched: the student's own book card is read-only (404), anything else shares the generic 403.
export async function notEditable(admin: SupabaseClient, studentId: string, cardId: string): Promise<Response> {
  const { data } = await admin
    .from('vocab_cards')
    .select('id')
    .eq('id', cardId)
    .eq('student_id', studentId)
    .eq('source_kind', 'book')
    .maybeSingle()
  if (!data) return rejectIdentity()
  return json({ error: 'book_card_readonly', message: 'Từ trong sổ có sẵn không sửa hay xoá được, chỉ gỡ khỏi bộ.' }, 404)
}

export function cardWriteError(
  admin: SupabaseClient,
  studentId: string,
  word: string | null,
  error: PostgrestError,
  where: string,
): Response | Promise<Response> {
  if (error.code === '23505' && word !== null) return duplicateWord(admin, studentId, word)
  // Deck deleted mid-flight or not this student's: the composite FK is the last line of defence.
  if (error.code === '23503' && error.message.includes('vocab_cards_deck_fk')) return rejectIdentity()
  if (error.code === '23503') return badRequest('Nguồn (đề/đoạn/câu) không tồn tại.')
  if (error.code === 'P0001' && error.message.startsWith('VOCAB_CAP_REACHED')) {
    return json({ error: 'card_cap_reached', message: 'Sổ từ đã đủ 1000 thẻ. Xoá bớt thẻ cũ để thêm.' }, 409)
  }
  if (error.code === '23514') return badRequest('Dữ liệu thẻ không hợp lệ.')
  return serverError(where, error)
}
