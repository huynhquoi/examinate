import type { SupabaseClient } from '@supabase/supabase-js'
import { makeStudentAccounts } from './account-fixtures.ts'
import { postFunction } from './exam-fixtures.ts'
import type { FixtureRow } from './vocab-book-fixture.ts'

export type VocabCall<T = Record<string, unknown>> = { status: number; json: (T & Record<string, unknown>) | null }

export type VocabStudent = { id: string; token: string }

export function makeVocabFixtures(admin: SupabaseClient, env: { apiUrl: string; anonKey: string }, teacherId: string) {
  const accounts = makeStudentAccounts(admin, env, teacherId)
  const vocabUrl = `${env.apiUrl}/functions/v1/vocab`

  const mkStudent = (label: string): Promise<VocabStudent> => accounts.mk(`Vocab Verify ${label}`)

  async function call<T = Record<string, unknown>>(
    token: string,
    action: string,
    extra: Record<string, unknown> = {},
  ): Promise<VocabCall<T>> {
    const r = await postFunction(vocabUrl, { action, ...extra }, token)
    return { status: r.status, json: r.json as VocabCall<T>['json'] }
  }

  async function insertCards(studentId: string, words: string[], deckId: string | null = null) {
    const rows = words.map((word) => ({ student_id: studentId, word, source_kind: 'manual', deck_id: deckId }))
    const { error } = await admin.from('vocab_cards').insert(rows)
    if (error) throw new Error(`chèn thẻ fixture thất bại: ${error.message}`)
  }

  async function countRows(table: 'vocab_cards' | 'vocab_decks', studentId: string): Promise<number> {
    const { count } = await admin.from(table).select('id', { count: 'exact', head: true }).eq('student_id', studentId)
    return count ?? -1
  }

  // Applying the same name again updates the book, like a re-import.
  async function applyBook(name: string, words: FixtureRow[]): Promise<string> {
    const { data, error } = await admin.rpc('vocab_book_apply', { p_name: name, p_words: words, p_user_id: teacherId })
    if (error) throw new Error(`tạo sổ fixture thất bại: ${error.message}`)
    return (data as { bookId: string }).bookId
  }

  return { vocabUrl, mkStudent, call, insertCards, countRows, applyBook, cleanup: accounts.cleanup }
}
