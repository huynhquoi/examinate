import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { DETAIL_COLUMNS, type DetailRow, toDetail } from './book-word-detail.ts'
import { newFsrsRow, previewIntervals } from './fsrs-scheduler.ts'
import { applyBookFilter, parseBookFilter, visibleBook } from './vocab-book-filter.ts'
import { badRequest, serverError } from './vocab-card-row.ts'
import { parsePage } from './vocab-input.ts'

const PAGE_SIZE = 50
const NEW_LIMIT = 20
// PostgREST can only order an RPC by a column that is also selected.
const ORDER_COLUMN = 'position'

type BookRow = { id: string; name: string; word_count: number; learned_count: number; due_count: number }
type WordRow = {
  id: string
  word: string
  pos: string | null
  level: string | null
  ipa_us: string | null
  meaning: string
  tests_count: number | null
  part: number | null
  learned: boolean
  due: boolean
  deck_id: string | null
}

export async function handleBookList(admin: SupabaseClient, studentId: string): Promise<Response> {
  const { data, error } = await admin.rpc('vocab_book_list', { p_student_id: studentId })
  if (error) return serverError('book-list', error)
  return json({
    books: ((data ?? []) as BookRow[]).map((b) => ({
      id: b.id,
      name: b.name,
      wordCount: b.word_count,
      learnedCount: b.learned_count,
      dueCount: b.due_count,
    })),
  })
}

// Which filters this book has data for, so the screen can hide the others.
async function loadFacets(admin: SupabaseClient, bookId: string) {
  const some = () => admin.from('vocab_book_words').select('id').eq('book_id', bookId).limit(1)
  const [level, part, tests] = await Promise.all([
    some().not('level', 'is', null),
    some().not('part', 'is', null),
    some().gte('tests_count', 2),
  ])
  const has = (r: { data: unknown[] | null }) => (r.data ?? []).length > 0
  return { error: level.error ?? part.error ?? tests.error, facets: { level: has(level), part: has(part), tests: has(tests) } }
}

export async function handleBookWords(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const filter = parseBookFilter(body)
  if (!filter.ok) return badRequest(filter.message)
  const book = await visibleBook(admin, body.bookId)
  if (!book.ok) return book.response

  const page = parsePage(body.page)
  const from = (page - 1) * PAGE_SIZE
  const query = admin
    .rpc('vocab_book_words_for', { p_student_id: studentId, p_book_id: book.id }, { count: 'exact' })
    .select(`${ORDER_COLUMN}, id, word, pos, level, ipa_us, meaning, tests_count, part, learned, due, deck_id`)
  const [words, facets] = await Promise.all([
    applyBookFilter(query, filter.value).order(ORDER_COLUMN).range(from, from + PAGE_SIZE - 1),
    loadFacets(admin, book.id),
  ])
  // Past the last page (the filter shrank the list): answer page 1 instead of failing.
  if (words.error?.code === 'PGRST103' && page > 1) return handleBookWords(admin, studentId, { ...body, page: 1 })
  if (words.error) return serverError('book-words', words.error)
  if (facets.error) return serverError('book-words', facets.error)

  return json({
    bookName: book.name,
    facets: facets.facets,
    words: ((words.data ?? []) as unknown as WordRow[]).map((w) => ({
      id: w.id,
      word: w.word,
      pos: w.pos,
      level: w.level,
      ipaUs: w.ipa_us,
      meaning: w.meaning,
      testsCount: w.tests_count,
      part: w.part,
      deckId: w.deck_id,
      status: w.due ? 'due' : w.learned ? 'learned' : 'new',
    })),
    page,
    pageSize: PAGE_SIZE,
    total: words.count ?? 0,
  })
}

export async function handleBookNew(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const filter = parseBookFilter(body)
  if (!filter.ok) return badRequest(filter.message)
  const book = await visibleBook(admin, body.bookId)
  if (!book.ok) return book.response

  const query = admin
    .rpc('vocab_book_words_for', { p_student_id: studentId, p_book_id: book.id }, { count: 'exact' })
    .select(`${ORDER_COLUMN}, id, deck_id, ${DETAIL_COLUMNS}`)
    .is('learned', false)
  const { data, error, count } = await applyBookFilter(query, filter.value).order(ORDER_COLUMN).limit(NEW_LIMIT)
  if (error) return serverError('book-new', error)

  const now = new Date()
  const previews = previewIntervals(newFsrsRow(now), now)
  return json({
    bookName: book.name,
    words: ((data ?? []) as unknown as (DetailRow & { id: string; deck_id: string | null })[]).map((w) => ({
      id: w.id,
      word: w.word,
      deckId: w.deck_id,
      detail: toDetail(w),
      previews,
    })),
    totalNew: count ?? 0,
  })
}
