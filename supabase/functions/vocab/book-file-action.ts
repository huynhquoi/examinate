import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { bookNotFound } from './vocab-book-filter.ts'
import { badRequest, cardWriteError } from './vocab-card-row.ts'
import { ownsDeck } from './vocab-deck-access.ts'
import { isUuid } from './vocab-input.ts'

// One screen page of a book.
const MAX_WORDS = 50

// Files shared-book words into one of the student's decks, whether or not they have been learnt yet.
export async function handleBookFile(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const { wordIds, deckId } = body
  if (!Array.isArray(wordIds) || wordIds.length === 0 || wordIds.length > MAX_WORDS || !wordIds.every(isUuid)) {
    return badRequest(`Chọn từ 1 đến ${MAX_WORDS} từ.`)
  }
  if (!isUuid(deckId)) return badRequest('Chọn bộ từ để thêm vào.')
  const access = await ownsDeck(admin, studentId, deckId)
  if (!access.ok) return access.response

  const { data, error } = await admin.rpc('vocab_book_add_to_deck', {
    p_student_id: studentId,
    p_deck_id: deckId,
    p_word_ids: wordIds,
  })
  if (error) return cardWriteError(admin, studentId, null, error, 'book-file')
  if (data === 0) return bookNotFound()
  return json({ filed: data, deckName: access.name })
}
