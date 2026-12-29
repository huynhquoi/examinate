import type { PostgrestError, SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { badRequest, serverError } from './vocab-card-row.ts'
import { isUuid, parseDeckName } from './vocab-input.ts'

type DeckRow = { id: string; name: string; created_at: string }
const toDeckDto = (d: DeckRow) => ({ id: d.id, name: d.name, createdAt: d.created_at })

function deckWriteError(error: PostgrestError, name: string, where: string): Response {
  if (error.code === '23505') {
    return json({ error: 'duplicate_deck', message: `Đã có bộ từ tên "${name}".` }, 409)
  }
  if (error.code === 'P0001' && error.message.startsWith('VOCAB_DECK_CAP_REACHED')) {
    return json({ error: 'deck_cap_reached', message: 'Đã có 50 bộ từ. Xoá bớt bộ cũ để tạo bộ mới.' }, 409)
  }
  return serverError(where, error)
}

export async function handleDeckCreate(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const name = parseDeckName(body.name)
  if (!name.ok) return badRequest(name.message)

  const { data, error } = await admin
    .from('vocab_decks')
    .insert({ student_id: studentId, name: name.value })
    .select('id, name, created_at')
    .single()
  if (error) return deckWriteError(error, name.value, 'deck-create')
  return json({ deck: toDeckDto(data as DeckRow) })
}

export async function handleDeckRename(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!isUuid(body.deckId)) return badRequest('deckId không hợp lệ.')
  const name = parseDeckName(body.name)
  if (!name.ok) return badRequest(name.message)

  const { data, error } = await admin
    .from('vocab_decks')
    .update({ name: name.value })
    .eq('id', body.deckId)
    .eq('student_id', studentId)
    .select('id, name, created_at')
  if (error) return deckWriteError(error, name.value, 'deck-rename')
  const row = (data ?? [])[0] as DeckRow | undefined
  if (!row) return rejectIdentity()
  return json({ deck: toDeckDto(row) })
}

// Cards of a deleted deck fall back to uncategorized via ON DELETE SET NULL (deck_id); their schedule is untouched.
export async function handleDeckDelete(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!isUuid(body.deckId)) return badRequest('deckId không hợp lệ.')

  const { count, error: countError } = await admin
    .from('vocab_cards')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', studentId)
    .eq('deck_id', body.deckId)
    // Book words just go back to their book, never to uncategorized.
    .neq('source_kind', 'book')
  if (countError) return serverError('deck-delete', countError)

  const { data, error } = await admin
    .from('vocab_decks')
    .delete()
    .eq('id', body.deckId)
    .eq('student_id', studentId)
    .select('id')
  if (error) return serverError('deck-delete', error)
  if (!data || data.length === 0) return rejectIdentity()
  return json({ ok: true, movedCards: count ?? 0 })
}
