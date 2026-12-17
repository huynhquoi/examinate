import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { badRequest, CARD_COLUMNS, type CardRow, cardWriteError, toCardDto } from './vocab-card-row.ts'
import { ownsDeck } from './vocab-deck-access.ts'
import { parseContext, parseDeckId, parseMeaning, parseSource, parseWord } from './vocab-input.ts'

export async function handleCreate(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const word = parseWord(body.word)
  if (!word.ok) return badRequest(word.message)
  const meaning = parseMeaning(body.meaning)
  if (!meaning.ok) return badRequest(meaning.message)
  const context = parseContext(body.contextSentence)
  if (!context.ok) return badRequest(context.message)
  const deckId = parseDeckId(body.deckId)
  if (!deckId.ok) return badRequest(deckId.message)
  const source = parseSource(body)
  if (!source.ok) return badRequest(source.message)

  if (deckId.value !== null) {
    const access = await ownsDeck(admin, studentId, deckId.value)
    if (!access.ok) return access.response
  }

  // The context sentence is a client snapshot of a review screen; this function never reads question tables.
  const { data, error } = await admin
    .from('vocab_cards')
    .insert({
      student_id: studentId,
      deck_id: deckId.value,
      word: word.value,
      meaning: meaning.value,
      context_sentence: context.value,
      ...source.value,
    })
    .select(CARD_COLUMNS)
    .single()
  if (error) return cardWriteError(admin, studentId, word.value, error, 'create')

  return json({ card: toCardDto(data as unknown as CardRow) })
}
