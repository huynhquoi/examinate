import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { badRequest, CARD_COLUMNS, type CardRow, cardWriteError, findCardByWord, toCardDto } from './vocab-card-row.ts'
import { ownsDeck } from './vocab-deck-access.ts'
import { type CardSource, parseContext, parseDeckId, parseMeaning, parseSource, parseWord } from './vocab-input.ts'

type NewCard = CardSource & {
  deck_id: string | null
  word: string
  meaning: string | null
  context_sentence: string | null
}

// A word already learnt from a shared book becomes the student's own card; the FSRS columns stay untouched.
async function adoptBookCard(admin: SupabaseClient, studentId: string, card: NewCard) {
  const { card: existing } = await findCardByWord(admin, studentId, card.word)
  if (existing?.source_kind !== 'book') return null
  const now = new Date().toISOString()
  return await admin
    .from('vocab_cards')
    // Meaning and context come only from the student: book content must never reach the Excel export.
    .update({ ...card, deck_id: card.deck_id ?? existing.deck_id, created_at: now, updated_at: now })
    .eq('id', existing.id)
    .eq('student_id', studentId)
    .eq('source_kind', 'book')
    .select(CARD_COLUMNS)
    .maybeSingle()
}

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
  const card: NewCard = {
    deck_id: deckId.value,
    word: word.value,
    meaning: meaning.value,
    context_sentence: context.value,
    ...source.value,
  }
  const { data, error } = await admin
    .from('vocab_cards')
    .insert({ student_id: studentId, ...card })
    .select(CARD_COLUMNS)
    .single()
  if (error?.code === '23505') {
    const adopted = await adoptBookCard(admin, studentId, card)
    if (adopted?.error) return cardWriteError(admin, studentId, word.value, adopted.error, 'create')
    if (adopted?.data) return json({ card: toCardDto(adopted.data as unknown as CardRow) })
  }
  if (error) return cardWriteError(admin, studentId, word.value, error, 'create')

  return json({ card: toCardDto(data as unknown as CardRow) })
}
