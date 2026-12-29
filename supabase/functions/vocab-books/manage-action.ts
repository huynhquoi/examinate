import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { rejectIfAssigned } from '../_shared/assigned-classes.ts'
import { json, UUID_RE } from '../_shared/http.ts'
import { badName, readBookName } from './book-name.ts'

export const BOOK_COLUMNS_SELECT = 'id, name, is_hidden, word_count, created_at, updated_at'
const UNIQUE_VIOLATION = '23505'
const FK_VIOLATION = '23503'

export type BookRecord = {
  id: string
  name: string
  is_hidden: boolean
  word_count: number
  created_at: string
  updated_at: string
}

export const toBook = (b: BookRecord) => ({
  id: b.id,
  name: b.name,
  isHidden: b.is_hidden,
  wordCount: b.word_count,
  createdAt: b.created_at,
  updatedAt: b.updated_at,
})

export const notFound = () => json({ error: 'not_found', message: 'Sổ này không còn nữa. Tải lại trang.' }, 404)

export function dbError(action: string, error: { code?: string }): Response {
  console.error(`vocab-books ${action} thất bại: ${error.code ?? '?'}`)
  return json({ error: 'db_error', message: 'Thao tác với sổ thất bại. Thử lại sau.' }, 500)
}

export async function handleList(admin: SupabaseClient): Promise<Response> {
  const { data, error } = await admin.from('vocab_books').select(BOOK_COLUMNS_SELECT).order('name')
  if (error) return dbError('list', error)
  return json({ books: (data as BookRecord[]).map(toBook) })
}

export async function handleManage(
  req: Request,
  admin: SupabaseClient,
  action: 'set-hidden' | 'rename' | 'delete',
): Promise<Response> {
  let body: { bookId?: unknown; isHidden?: unknown; name?: unknown } | null
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  const bookId = body?.bookId
  if (typeof bookId !== 'string' || !UUID_RE.test(bookId)) {
    return json({ error: 'bad_request', message: 'Thiếu bookId.' }, 400)
  }

  if (action === 'delete') {
    const assigned = await rejectIfAssigned(admin, 'book_id', bookId)
    if (assigned) return assigned
    // Words cascade; cards students already learnt stay in their own deck.
    const { data, error } = await admin.from('vocab_books').delete().eq('id', bookId).select('id').maybeSingle()
    // Assigned between the check and the delete: the FK refuses, so read the class names again.
    if (error?.code === FK_VIOLATION) return (await rejectIfAssigned(admin, 'book_id', bookId)) ?? dbError(action, error)
    if (error) return dbError(action, error)
    return data ? json({ ok: true }) : notFound()
  }

  let patch: { is_hidden: boolean } | { name: string }
  if (action === 'set-hidden') {
    if (typeof body?.isHidden !== 'boolean') return json({ error: 'bad_request', message: 'Thiếu isHidden.' }, 400)
    patch = { is_hidden: body.isHidden }
  } else {
    const name = readBookName(body?.name)
    if (name === null) return badName()
    patch = { name }
  }

  // updated_at tracks the words only, so hiding or renaming leaves it alone.
  const { data, error } = await admin.from('vocab_books').update(patch).eq('id', bookId).select(BOOK_COLUMNS_SELECT).maybeSingle()
  if (error?.code === UNIQUE_VIOLATION) {
    return json({ error: 'duplicate_book', message: 'Đã có sổ khác mang tên này.' }, 409)
  }
  if (error) return dbError(action, error)
  return data ? json({ book: toBook(data as BookRecord) }) : notFound()
}
