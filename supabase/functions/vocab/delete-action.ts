import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { badRequest, notEditable, serverError } from './vocab-card-row.ts'
import { isUuid } from './vocab-input.ts'

export async function handleDelete(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!isUuid(body.cardId)) return badRequest('cardId không hợp lệ.')

  const { data, error } = await admin
    .from('vocab_cards')
    .delete()
    .eq('id', body.cardId)
    .eq('student_id', studentId)
    .neq('source_kind', 'book')
    .select('id')
  if (error) return serverError('delete', error)
  if (!data || data.length === 0) return notEditable(admin, studentId, body.cardId)
  return json({ ok: true })
}
