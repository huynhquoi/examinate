import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'
import { BOOK_COLUMNS, BOOK_FIELDS, type BookField } from './parse-vocab-book.ts'
import { BOOK_COLUMNS_SELECT, dbError, notFound, toBook, type BookRecord } from './manage-action.ts'
import { BOOK_LEVELS, readField } from './validate-vocab-book.ts'

const PAGE_SIZE = 50
const MAX_PAGE = 1000
const MAX_QUERY_CHARS = 100
// The headword is how a book word finds its student cards, so it only changes through an import.
const EDITABLE = BOOK_FIELDS.filter((f) => f !== 'word')

const badRequest = (message: string) => json({ error: 'bad_request', message }, 400)

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null
  } catch {
    return null
  }
}

export async function handleWords(req: Request, admin: SupabaseClient): Promise<Response> {
  const body = await readBody(req)
  if (!body) return badRequest('Body phải là JSON.')
  const { bookId, query = '', part = null, level = null, edited = false, page = 1 } = body
  if (typeof bookId !== 'string' || !UUID_RE.test(bookId)) return badRequest('Thiếu bookId.')
  if (typeof query !== 'string' || query.length > MAX_QUERY_CHARS) return badRequest('Từ khoá không hợp lệ.')
  if (part !== null && !(Number.isInteger(part) && Number(part) >= 1 && Number(part) <= 7)) {
    return badRequest('Part phải từ 1 đến 7.')
  }
  if (level !== null && !BOOK_LEVELS.includes(level as string)) return badRequest('Cấp độ không hợp lệ.')
  if (typeof edited !== 'boolean') return badRequest('edited phải là true hoặc false.')
  if (!Number.isInteger(page) || Number(page) < 1 || Number(page) > MAX_PAGE) return badRequest('Số trang không hợp lệ.')

  const [book, words] = await Promise.all([
    admin.from('vocab_books').select(BOOK_COLUMNS_SELECT).eq('id', bookId).maybeSingle(),
    admin.rpc('vocab_book_words_page', {
      p_book_id: bookId, p_query: query.normalize('NFC'), p_part: part, p_level: level, p_edited: edited,
      p_limit: PAGE_SIZE, p_offset: (Number(page) - 1) * PAGE_SIZE,
    }),
  ])
  const error = book.error ?? words.error
  if (error) return dbError('words', error)
  if (!book.data) return notFound()
  return json({ book: toBook(book.data as BookRecord), pageSize: PAGE_SIZE, ...words.data })
}

export async function handleUpdateWord(req: Request, admin: SupabaseClient): Promise<Response> {
  const body = await readBody(req)
  if (!body) return badRequest('Body phải là JSON.')
  const { wordId, fields } = body
  if (typeof wordId !== 'string' || !UUID_RE.test(wordId)) return badRequest('Thiếu wordId.')
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || Object.keys(fields).length === 0) {
    return badRequest('Thiếu nội dung cần sửa.')
  }

  const clean: Partial<Record<BookField, string | number | null>> = {}
  const problems: Partial<Record<BookField, string>> = {}
  for (const [key, raw] of Object.entries(fields)) {
    const field = key as BookField
    if (!EDITABLE.includes(field)) return badRequest('Có cột không sửa được ở đây. Đổi từ gốc thì sửa trong file Excel.')
    if (raw !== null && typeof raw !== 'string' && typeof raw !== 'number') {
      problems[field] = `cột "${BOOK_COLUMNS[field]}" không hợp lệ`
      continue
    }
    const text = raw === null ? '' : String(raw).normalize('NFC').trim()
    if (text === '') {
      if (field === 'meaning') problems[field] = `thiếu "${BOOK_COLUMNS[field]}"`
      else clean[field] = null
      continue
    }
    const read = readField(field, text)
    if ('problem' in read) problems[field] = read.problem
    else clean[field] = read.value
  }
  if (Object.keys(problems).length > 0) {
    return json({ error: 'invalid_fields', message: Object.values(problems).join('; '), fields: problems }, 400)
  }

  const { data, error } = await admin.rpc('vocab_book_word_update', { p_word_id: wordId, p_fields: clean })
  if (error) return dbError('update-word', error)
  return data
    ? json({ word: data })
    : json({ error: 'not_found', message: 'Từ này không còn trong sổ. Tải lại trang.' }, 404)
}
