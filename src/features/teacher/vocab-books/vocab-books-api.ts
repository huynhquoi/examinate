import { supabase } from '@/lib/supabase-client'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { EdgeFunctionError, unwrapFunctionResponse as unwrap } from '../unwrap-function-response'

export type VocabBook = {
  id: string
  name: string
  isHidden: boolean
  wordCount: number
  createdAt: string
  updatedAt: string
}

export type BookPreview = {
  ok: true
  name: string
  fileHash: string
  wordCount: number
  bookId: string | null
  currentCount: number
  added: number
  changed: number
  removed: number
  unchanged: number
  samples: { added: string[]; changed: string[]; removed: string[] }
  ignoredColumns: string[]
  editedOverwrites?: { count: number; samples: string[] }
}

export type BookIssues = {
  ok: false
  issueCount: number
  issues: { row: number | null; message: string }[]
  issuesText: string
}

export type BookApplyResult = {
  bookId: string
  created: boolean
  wordCount: number
  added: number
  changed: number
  removed: number
  unchanged: number
}

export type EditableWordField =
  | 'pos' | 'level' | 'ipa_us' | 'ipa_uk' | 'meaning' | 'example' | 'example_vi' | 'collocations' | 'synonyms'
  | 'antonyms' | 'family' | 'tip' | 'tests_count' | 'tests' | 'part' | 'question_no'

export type BookWord = Record<EditableWordField, string | number | null> & {
  id: string
  word: string
  meaning: string
  edited_at: string | null
}

export type BookWordsQuery = {
  bookId: string
  query: string
  part: number | null
  level: string | null
  edited: boolean
  page: number
}

export type BookWordsPage = { book: VocabBook; pageSize: number; total: number; words: BookWord[] }

async function call<T>(action: string, body: FormData | Record<string, unknown>): Promise<T> {
  const res = await supabase.functions.invoke(withFunctionRegion(`vocab-books?action=${action}`), { body })
  // Also happens when a chosen file was edited on disk: the browser refuses to read it again.
  if (res.error?.name === 'FunctionsFetchError') {
    const hint = body instanceof FormData ? ' Nếu vừa sửa file, hãy chọn lại file đó.' : ''
    throw new EdgeFunctionError(`Không gửi được yêu cầu. Kiểm tra mạng rồi thử lại.${hint}`)
  }
  return unwrap<T>(Promise.resolve(res))
}

function bookForm(file: File, name: string): FormData {
  const form = new FormData()
  form.append('file', file)
  form.append('name', name)
  return form
}

export const listBooks = () => call<{ books: VocabBook[] }>('list', {}).then((r) => r.books)

export const previewBook = (file: File, name: string) =>
  call<BookPreview | BookIssues>('preview', bookForm(file, name))

export function applyBook(file: File, name: string, fileHash: string): Promise<BookApplyResult> {
  const form = bookForm(file, name)
  form.append('fileHash', fileHash)
  return call('apply', form)
}

export const setBookHidden = (input: { bookId: string; isHidden: boolean }) => call('set-hidden', input)
export const renameBook = (input: { bookId: string; name: string }) => call('rename', input)
export const deleteBook = (bookId: string) => call('delete', { bookId })

export const listBookWords = (query: BookWordsQuery) => call<BookWordsPage>('words', query)
export const updateBookWord = (input: { wordId: string; fields: Partial<Record<EditableWordField, string>> }) =>
  call<{ word: BookWord }>('update-word', input)
