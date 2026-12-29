import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { type DeckFilter, parseDeckFilter } from './vocab-input.ts'
import { badRequest, serverError } from './vocab-card-row.ts'

export type DeckAccess = { ok: true; name: string } | { ok: false; response: Response }

// Foreign and missing decks share the generic 403, like foreign attempts.
export async function ownsDeck(admin: SupabaseClient, studentId: string, deckId: string): Promise<DeckAccess> {
  const { data, error } = await admin
    .from('vocab_decks')
    .select('name')
    .eq('id', deckId)
    .eq('student_id', studentId)
    .maybeSingle()
  if (error) return { ok: false, response: serverError('deck-access', error) }
  if (!data) return { ok: false, response: rejectIdentity() }
  return { ok: true, name: data.name }
}

export type ResolvedDeckFilter =
  | { ok: true; filter: DeckFilter; deckName: string | null }
  | { ok: false; response: Response }

export async function resolveDeckFilter(
  admin: SupabaseClient,
  studentId: string,
  raw: unknown,
): Promise<ResolvedDeckFilter> {
  const parsed = parseDeckFilter(raw)
  if (!parsed.ok) return { ok: false, response: badRequest(parsed.message) }
  if (parsed.value.kind !== 'deck') return { ok: true, filter: parsed.value, deckName: null }
  const access = await ownsDeck(admin, studentId, parsed.value.deckId)
  return access.ok ? { ok: true, filter: parsed.value, deckName: access.name } : access
}

type DeckFilterable<Q> = {
  eq(column: string, value: string): Q
  neq(column: string, value: string): Q
  is(column: string, value: null): Q
}

export function applyDeckFilter<Q extends DeckFilterable<Q>>(query: Q, filter: DeckFilter): Q {
  if (filter.kind === 'deck') return query.eq('deck_id', filter.deckId)
  if (filter.kind === 'uncategorized') return query.is('deck_id', null).neq('source_kind', 'book')
  return query
}
