import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { badRequest, CARD_COLUMNS, type CardStatus } from './vocab-card-row.ts'
import { applyDeckFilter, resolveDeckFilter } from './vocab-deck-access.ts'
import { escapeLike, isUuid, type Parsed, parseQuery } from './vocab-input.ts'
import type { DeckFilter } from './vocab-input.ts'

export type ListSort = 'due' | 'recent' | 'az'

type ListFilter = {
  deck: DeckFilter
  q: string | null
  examId: string | null
  status: CardStatus | null
  sort: ListSort
}

const STATUSES: readonly string[] = ['due', 'learning', 'remembered']
const SORTS: readonly string[] = ['due', 'recent', 'az']

function parseStatus(raw: unknown): Parsed<CardStatus | null> {
  if (raw === undefined || raw === null) return { ok: true, value: null }
  return typeof raw === 'string' && STATUSES.includes(raw)
    ? { ok: true, value: raw as CardStatus }
    : { ok: false, message: 'status không hợp lệ.' }
}

function parseSort(raw: unknown): Parsed<ListSort> {
  if (raw === undefined || raw === null) return { ok: true, value: 'due' }
  return typeof raw === 'string' && SORTS.includes(raw)
    ? { ok: true, value: raw as ListSort }
    : { ok: false, message: 'sort không hợp lệ.' }
}

export type ParsedListFilter = { ok: true; filter: ListFilter } | { ok: false; response: Response }

export async function parseListFilter(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<ParsedListFilter> {
  const q = parseQuery(body.q)
  if (!q.ok) return { ok: false, response: badRequest(q.message) }
  const status = parseStatus(body.status)
  if (!status.ok) return { ok: false, response: badRequest(status.message) }
  const sort = parseSort(body.sort)
  if (!sort.ok) return { ok: false, response: badRequest(sort.message) }
  const examId = body.examId
  if (examId !== undefined && examId !== null && !isUuid(examId)) {
    return { ok: false, response: badRequest('examId không hợp lệ.') }
  }
  const deck = await resolveDeckFilter(admin, studentId, body.deck)
  if (!deck.ok) return { ok: false, response: deck.response }
  return {
    ok: true,
    filter: { deck: deck.filter, q: q.value, examId: isUuid(examId) ? examId : null, status: status.value, sort: sort.value },
  }
}

// PostgREST or() value: LIKE-escaped, then double-quoted so `,` `(` `)` stay literal; inside quotes only `\` and `"` need a backslash.
export const orValue = (q: string) => `"${`%${escapeLike(q)}%`.replace(/[\\"]/g, '\\$&')}"`

// Shared by list and export so both honour the same filter, except for shared-book words.
export function buildFilteredQuery(admin: SupabaseClient, studentId: string, f: ListFilter, now: Date, forScreen: boolean) {
  let query = admin
    .from('vocab_cards')
    .select(CARD_COLUMNS, forScreen ? { count: 'exact' } : undefined)
    .eq('student_id', studentId)
  // Shared books are system content: words filed into a deck show on screen, but never reach the Excel export.
  query = forScreen ? query.or('source_kind.neq.book,deck_id.not.is.null') : query.neq('source_kind', 'book')
  query = applyDeckFilter(query, f.deck)
  if (f.examId !== null) query = query.eq('exam_id', f.examId)
  if (f.q !== null) {
    const v = orValue(f.q)
    query = query.or(`word.ilike.${v},meaning.ilike.${v},context_sentence.ilike.${v}`)
  }
  const nowIso = now.toISOString()
  if (f.status === 'due') query = query.lte('due_at', nowIso)
  else if (f.status === 'learning') query = query.gt('due_at', nowIso).neq('state', 2)
  else if (f.status === 'remembered') query = query.gt('due_at', nowIso).eq('state', 2)

  if (f.sort === 'recent') query = query.order('created_at', { ascending: false })
  else if (f.sort === 'az') query = query.order('word', { ascending: true })
  else query = query.order('due_at', { ascending: true })
  return query.order('id')
}
