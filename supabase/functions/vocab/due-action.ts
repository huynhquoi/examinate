import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { loadDetails } from './book-word-detail.ts'
import { FSRS_COLUMNS, type FsrsRow, previewIntervals } from './fsrs-scheduler.ts'
import { visibleBook } from './vocab-book-filter.ts'
import { badRequest, serverError, wordKey } from './vocab-card-row.ts'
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
  const wantsBook = body.book !== undefined && body.book !== null
  if (wantsBook && deck.filter.kind !== 'all') return badRequest('Chỉ lọc theo bộ hoặc theo sổ, không cả hai.')
  const book = wantsBook ? await visibleBook(admin, body.book) : null
  if (book && !book.ok) return book.response

  const now = new Date()
  // Typed as string: the literal sends supabase-js's select parser past TypeScript's depth limit.
  const columns: string = `id, word, meaning, context_sentence, deck_id, ${FSRS_COLUMNS}`
  const query = book
    ? admin
        .rpc('vocab_book_due', { p_student_id: studentId, p_book_id: book.id }, { count: 'exact' })
        .select(columns)
    : applyDeckFilter(
        admin
          .from('vocab_cards')
          .select(columns, { count: 'exact' })
          .eq('student_id', studentId)
          .lte('due_at', now.toISOString()),
        deck.filter,
      )
  const { data, error, count } = await query.order('due_at').order('id').limit(DUE_LIMIT)
  if (error) return serverError('due', error)

  const rows = (data ?? []) as unknown as DueRow[]
  const details = await loadDetails(admin, rows.map((r) => r.word), book?.id ?? null)
  const cards = rows.map((row) => ({
    id: row.id,
    word: row.word,
    meaning: row.meaning,
    contextSentence: row.context_sentence,
    deckId: row.deck_id,
    state: row.state,
    reps: row.reps,
    previews: previewIntervals(row, now),
    detail: details.get(wordKey(row.word)) ?? null,
  }))
  return json({ cards, totalDue: count ?? 0, deckName: deck.deckName, bookName: book?.name ?? null })
}
