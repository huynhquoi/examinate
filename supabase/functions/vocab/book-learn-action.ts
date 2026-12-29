import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { fromCard, newFsrsRow, reviewRow } from './fsrs-scheduler.ts'
import { finishReview, reviewConflict } from './review-outcome.ts'
import { bookNotFound } from './vocab-book-filter.ts'
import { badRequest, findCardByWord, serverError } from './vocab-card-row.ts'
import { isUuid, parseRating } from './vocab-input.ts'

const CONTEXT_MAX = 300

// Counted in code points like char_length() in the card's CHECK.
const clip = (s: string | null) => (s === null ? null : Array.from(s).slice(0, CONTEXT_MAX).join(''))

// First rating of a book word: the card is created here, already graded, so an unlearnt word never costs a row.
export async function handleBookLearn(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!isUuid(body.wordId)) return badRequest('wordId không hợp lệ.')
  const rating = parseRating(body.rating)
  if (!rating.ok) return badRequest(rating.message)

  const { data: word, error } = await admin
    .from('vocab_book_words')
    .select('word, meaning, example, vocab_books!inner(is_hidden)')
    .eq('id', body.wordId)
    .eq('vocab_books.is_hidden', false)
    .maybeSingle()
  if (error) return serverError('book-learn', error)
  if (!word) return bookNotFound()

  let { card, error: cardError } = await findCardByWord(admin, studentId, word.word)
  if (cardError) return serverError('book-learn', cardError)

  const now = new Date()
  // The first rating never depends on the card's own values, only on it being unreviewed.
  const { next, intervalSeconds } = reviewRow(newFsrsRow(now), rating.value, now)
  const graded = { ...fromCard(next), updated_at: now.toISOString() }
  if (!card) {
    const { data: created, error: insertError } = await admin
      .from('vocab_cards')
      .insert({
        student_id: studentId,
        source_kind: 'book',
        word: word.word,
        meaning: word.meaning,
        context_sentence: clip(word.example),
        ...graded,
      })
      .select('id')
      .single()
    if (created) return await finishReview(admin, studentId, created.id, rating.value, next, intervalSeconds, now)
    if (insertError?.code !== '23505') return serverError('book-learn', insertError)
    // A parallel request created the card: filing or adding it graded nothing, so this rating must still count.
    ;({ card, error: cardError } = await findCardByWord(admin, studentId, word.word))
    if (cardError) return serverError('book-learn', cardError)
  }
  if (!card || card.reps > 0) return reviewConflict()

  // Already on a card but never reviewed: only the schedule moves, its meaning and deck stay.
  const { data: written, error: writeError } = await admin
    .from('vocab_cards')
    .update(graded)
    .eq('id', card.id)
    .eq('student_id', studentId)
    .eq('reps', 0)
    .select('id')
    .maybeSingle()
  if (writeError) return serverError('book-learn', writeError)
  if (!written) return reviewConflict()

  return await finishReview(admin, studentId, written.id, rating.value, next, intervalSeconds, now)
}
