import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { wordKey } from './vocab-card-row.ts'

export const DETAIL_COLUMNS =
  'word, pos, level, ipa_us, ipa_uk, meaning, example, example_vi, collocations, synonyms, antonyms, family, tip, tests_count, tests, part, question_no'

export type DetailRow = {
  word: string
  pos: string | null
  level: string | null
  ipa_us: string | null
  ipa_uk: string | null
  meaning: string
  example: string | null
  example_vi: string | null
  collocations: string | null
  synonyms: string | null
  antonyms: string | null
  family: string | null
  tip: string | null
  tests_count: number | null
  tests: string | null
  part: number | null
  question_no: number | null
}

export const toDetail = (r: DetailRow) => ({
  pos: r.pos,
  level: r.level,
  ipaUs: r.ipa_us,
  ipaUk: r.ipa_uk,
  meaning: r.meaning,
  example: r.example,
  exampleVi: r.example_vi,
  collocations: r.collocations,
  synonyms: r.synonyms,
  antonyms: r.antonyms,
  family: r.family,
  tip: r.tip,
  testsCount: r.tests_count,
  tests: r.tests,
  part: r.part,
  questionNo: r.question_no,
})

// Best-effort extra for the card back: a failed lookup must never block a review session.
export async function loadDetails(admin: SupabaseClient, words: string[], bookId: string | null) {
  // supabase-js does not escape `"` or `\` inside in(); no book word needs them.
  const keys = words.map(wordKey).filter((k) => !/["\\]/.test(k))
  const details = new Map<string, ReturnType<typeof toDetail>>()
  if (keys.length === 0) return details

  let query = admin
    .from('vocab_book_words')
    .select(`word_key, ${DETAIL_COLUMNS}, vocab_books!inner(name)`)
    .eq('vocab_books.is_hidden', false)
    .in('word_key', keys)
  if (bookId !== null) query = query.eq('book_id', bookId)
  // Names carry the ETS year, so descending order prefers the newest book.
  const { data, error } = await query.order('vocab_books(name)', { ascending: false })
  if (error) console.error(`vocab due: doc chi tiet tu loi ${error.code ?? '?'}`)

  for (const row of (data ?? []) as unknown as (DetailRow & { word_key: string })[]) {
    if (!details.has(row.word_key)) details.set(row.word_key, toDetail(row))
  }
  return details
}
