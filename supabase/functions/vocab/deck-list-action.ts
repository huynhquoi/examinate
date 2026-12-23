import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { serverError } from './vocab-card-row.ts'

type SummaryRow = { deck_id: string | null; card_count: number; due_count: number }
type DeckRow = { id: string; name: string; created_at: string }

export async function handleDeckList(admin: SupabaseClient, studentId: string): Promise<Response> {
  const [decksRes, summaryRes] = await Promise.all([
    admin.from('vocab_decks').select('id, name, created_at').eq('student_id', studentId).order('name'),
    admin.rpc('vocab_deck_summary', { p_student_id: studentId }),
  ])
  if (decksRes.error) return serverError('deck-list', decksRes.error)
  if (summaryRes.error) return serverError('deck-list', summaryRes.error)

  const counts = new Map(((summaryRes.data ?? []) as SummaryRow[]).map((r) => [r.deck_id, r]))
  const countsOf = (deckId: string | null) => ({
    cardCount: counts.get(deckId)?.card_count ?? 0,
    dueCount: counts.get(deckId)?.due_count ?? 0,
  })

  let cardCount = 0
  let dueCount = 0
  for (const row of counts.values()) {
    cardCount += row.card_count
    dueCount += row.due_count
  }

  return json({
    decks: ((decksRes.data ?? []) as DeckRow[]).map((d) => ({
      id: d.id,
      name: d.name,
      ...countsOf(d.id),
      createdAt: d.created_at,
    })),
    uncategorized: countsOf(null),
    total: { cardCount, dueCount },
  })
}
