import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { badRequest, serverError } from './vocab-card-row.ts'
import { isUuid, type Parsed, parseQuery } from './vocab-input.ts'
import { orValue } from './vocab-list-filter.ts'

const LEVELS: readonly unknown[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export type BookFilter = { levels: string[]; part: number | null; minTests: number | null; q: string | null }

const isIntIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

export function parseBookFilter(body: Record<string, unknown>): Parsed<BookFilter> {
  const levels = body.levels ?? []
  if (!Array.isArray(levels) || levels.length > LEVELS.length || !levels.every((l) => LEVELS.includes(l))) {
    return { ok: false, message: 'levels không hợp lệ.' }
  }
  const part = body.part ?? null
  if (part !== null && !isIntIn(part, 1, 7)) return { ok: false, message: 'part phải là số nguyên 1–7.' }
  const minTests = body.minTests ?? null
  if (minTests !== null && !isIntIn(minTests, 1, 100)) {
    return { ok: false, message: 'minTests phải là số nguyên 1–100.' }
  }
  const q = parseQuery(body.q)
  if (!q.ok) return q
  return { ok: true, value: { levels, part, minTests, q: q.value } }
}

type BookFilterable<Q> = {
  eq(column: string, value: number): Q
  gte(column: string, value: number): Q
  in(column: string, values: string[]): Q
  or(filters: string): Q
}

export function applyBookFilter<Q extends BookFilterable<Q>>(query: Q, f: BookFilter): Q {
  let q = query
  if (f.levels.length > 0) q = q.in('level', f.levels)
  if (f.part !== null) q = q.eq('part', f.part)
  if (f.minTests !== null) q = q.gte('tests_count', f.minTests)
  if (f.q !== null) q = q.or(`word.ilike.${orValue(f.q)},meaning.ilike.${orValue(f.q)}`)
  return q
}

export const bookNotFound = () =>
  json({ error: 'book_not_found', message: 'Sổ từ này không còn hoặc đang được ẩn.' }, 404)

export type BookAccess = { ok: true; id: string; name: string } | { ok: false; response: Response }

// Hidden and missing books answer the same.
export async function visibleBook(admin: SupabaseClient, raw: unknown): Promise<BookAccess> {
  if (!isUuid(raw)) return { ok: false, response: badRequest('bookId không hợp lệ.') }
  const { data, error } = await admin
    .from('vocab_books')
    .select('id, name')
    .eq('id', raw)
    .eq('is_hidden', false)
    .maybeSingle()
  if (error) return { ok: false, response: serverError('book-access', error) }
  return data ? { ok: true, id: data.id, name: data.name } : { ok: false, response: bookNotFound() }
}
