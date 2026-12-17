import type { SupabaseClient } from '@supabase/supabase-js'
import { postFunction } from './exam-fixtures.ts'

export type VocabCall<T = Record<string, unknown>> = { status: number; json: (T & Record<string, unknown>) | null }

export type VocabStudent = { id: string; token: string }

// Placeholder roster names with a per-run suffix so a crashed run never leaves a duplicate name behind.
const RUN = Date.now().toString(36)

export function makeVocabFixtures(admin: SupabaseClient, apiUrl: string, teacherId: string) {
  const studentIds: string[] = []
  const vocabUrl = `${apiUrl}/functions/v1/vocab`

  async function mkStudent(label: string): Promise<VocabStudent> {
    const fullName = `Vocab Verify ${label} ${RUN}`
    const { data, error } = await admin
      .from('students')
      .insert({ full_name: fullName, created_by: teacherId })
      .select('id')
      .single()
    if (error || !data) throw new Error(`tạo học sinh thất bại: ${error?.message}`)
    studentIds.push(data.id)
    const join = await postFunction(`${apiUrl}/functions/v1/practice-join`, { name: fullName })
    const token = String(join.json?.identityToken ?? '')
    if (!token) throw new Error(`practice-join không trả token (${join.status})`)
    return { id: data.id, token }
  }

  async function call<T = Record<string, unknown>>(
    token: string,
    action: string,
    extra: Record<string, unknown> = {},
  ): Promise<VocabCall<T>> {
    const r = await postFunction(vocabUrl, { identityToken: token, action, ...extra })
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

  async function cleanup() {
    for (const id of studentIds) {
      const { error } = await admin.from('students').delete().eq('id', id)
      if (error) console.warn(`  ⚠ dọn học sinh ${id} thất bại: ${error.message}`)
    }
  }

  return { vocabUrl, mkStudent, call, insertCards, countRows, cleanup }
}
