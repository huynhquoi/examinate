import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { badRequest, CARD_COLUMNS, type CardRow, cardWriteError, notEditable, toCardDto } from './vocab-card-row.ts'
import { ownsDeck } from './vocab-deck-access.ts'
import { isUuid, parseContext, parseDeckId, parseMeaning, type Parsed, parseWord } from './vocab-input.ts'

const EDITABLE = [
  ['word', 'word', parseWord],
  ['meaning', 'meaning', parseMeaning],
  ['contextSentence', 'context_sentence', parseContext],
  ['deckId', 'deck_id', parseDeckId],
] as const

export async function handleUpdate(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!isUuid(body.cardId)) return badRequest('cardId không hợp lệ.')

  const patch: Record<string, string | null> = {}
  for (const [field, column, parse] of EDITABLE) {
    if (!(field in body)) continue
    const parsed: Parsed<string | null> = parse(body[field])
    if (!parsed.ok) return badRequest(parsed.message)
    patch[column] = parsed.value
  }
  if (Object.keys(patch).length === 0) {
    return badRequest('Không có trường nào để sửa.')
  }

  if (typeof patch.deck_id === 'string') {
    const access = await ownsDeck(admin, studentId, patch.deck_id)
    if (!access.ok) return access.response
  }

  let query = admin
    .from('vocab_cards')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', body.cardId)
    .eq('student_id', studentId)
  // A book card can change deck; its content stays read-only.
  if (Object.keys(patch).some((column) => column !== 'deck_id')) query = query.neq('source_kind', 'book')
  const { data, error } = await query.select(CARD_COLUMNS)
  if (error) return cardWriteError(admin, studentId, patch.word ?? null, error, 'update')

  const row = (data ?? [])[0] as unknown as CardRow | undefined
  if (!row) return notEditable(admin, studentId, body.cardId)
  return json({ card: toCardDto(row) })
}
