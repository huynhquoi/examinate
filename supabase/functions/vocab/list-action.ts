import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { type CardRow, serverError, toCardDto } from './vocab-card-row.ts'
import { parsePage } from './vocab-input.ts'
import { buildFilteredQuery, parseListFilter } from './vocab-list-filter.ts'

const PAGE_SIZE = 10

export async function handleList(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const parsed = await parseListFilter(admin, studentId, body)
  if (!parsed.ok) return parsed.response

  const page = parsePage(body.page)
  const from = (page - 1) * PAGE_SIZE
  const now = new Date()

  const { data, error, count } = await buildFilteredQuery(admin, studentId, parsed.filter, now, true).range(
    from,
    from + PAGE_SIZE - 1,
  )
  if (error) return serverError('list', error)

  return json({
    cards: ((data ?? []) as unknown as CardRow[]).map((r) => toCardDto(r, now)),
    page,
    pageSize: PAGE_SIZE,
    total: count ?? 0,
  })
}
