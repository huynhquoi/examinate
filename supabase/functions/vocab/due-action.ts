import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { FSRS_COLUMNS, type FsrsRow, previewIntervals } from './fsrs-scheduler.ts'
import { serverError } from './vocab-card-row.ts'
import { applyDeckFilter, resolveDeckFilter } from './vocab-deck-access.ts'

const DUE_LIMIT = 50

type DueRow = FsrsRow & {
  word: string
  meaning: string | null
  context_sentence: string | null
  deck_id: string | null
}

export async function handleDue(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const deck = await resolveDeckFilter(admin, studentId, body.deck)
  if (!deck.ok) return deck.response

  const now = new Date()
  let query = admin
    .from('vocab_cards')
    .select(`id, word, meaning, context_sentence, deck_id, ${FSRS_COLUMNS}`, { count: 'exact' })
    .eq('student_id', studentId)
    .lte('due_at', now.toISOString())
  query = applyDeckFilter(query, deck.filter)

  const { data, error, count } = await query.order('due_at').order('id').limit(DUE_LIMIT)
  if (error) return serverError('due', error)

  const cards = ((data ?? []) as unknown as DueRow[]).map((row) => ({
    id: row.id,
    word: row.word,
    meaning: row.meaning,
    contextSentence: row.context_sentence,
    deckId: row.deck_id,
    state: row.state,
    reps: row.reps,
    previews: previewIntervals(row, now),
  }))
  return json({ cards, totalDue: count ?? 0, deckName: deck.deckName })
}
