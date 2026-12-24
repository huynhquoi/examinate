import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { badRequest, CARD_COLUMNS, type CardRow, serverError, toCardDto } from './vocab-card-row.ts'
import { applyDeckFilter, resolveDeckFilter } from './vocab-deck-access.ts'
import { escapeLike, isUuid, parsePage, parseQuery } from './vocab-input.ts'

// Paged: the 1000-card cap equals the PostgREST row cap.
const PAGE_SIZE = 50

export async function handleList(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const q = parseQuery(body.q)
  if (!q.ok) return badRequest(q.message)
  const examId = body.examId
  if (examId !== undefined && examId !== null && !isUuid(examId)) return badRequest('examId không hợp lệ.')
  const deck = await resolveDeckFilter(admin, studentId, body.deck)
  if (!deck.ok) return deck.response

  const page = parsePage(body.page)
  const from = (page - 1) * PAGE_SIZE

  let query = admin.from('vocab_cards').select(CARD_COLUMNS, { count: 'exact' }).eq('student_id', studentId)
  query = applyDeckFilter(query, deck.filter)
  if (isUuid(examId)) query = query.eq('exam_id', examId)
  if (q.value !== null) query = query.ilike('word', `%${escapeLike(q.value)}%`)

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, from + PAGE_SIZE - 1)
  if (error) return serverError('list', error)

  return json({
    cards: ((data ?? []) as unknown as CardRow[]).map(toCardDto),
    page,
    pageSize: PAGE_SIZE,
    total: count ?? 0,
  })
}
