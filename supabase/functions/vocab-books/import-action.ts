import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import ExcelJS from 'npm:exceljs@4'
import JSZip from 'npm:jszip@3'
import { stripXlsxComments } from '../../../scripts/lib/exam-import/strip-xlsx-comments.ts'
import { json } from '../_shared/http.ts'
import { MAX_XLSX_BYTES } from '../_shared/parse-exam-xlsx.ts'
import { BookFormatError, parseVocabBook, type ParsedBook } from './parse-vocab-book.ts'
import { validateVocabBook, type BookIssue, type BookWord } from './validate-vocab-book.ts'
import { badName, readBookName } from './book-name.ts'

const MAX_SHOWN_ISSUES = 80
const MAX_SHOWN_COLUMNS = 10

type BookDiff = {
  bookId: string | null
  bookUpdatedAt: string | null
  currentCount: number
  added: number
  changed: number
  removed: number
  unchanged: number
  samples: { added: string[]; changed: string[]; removed: string[] }
  editedOverwrites: { count: number; samples: string[] }
}

export const fileTooLarge = () =>
  json(
    { error: 'too_large', message: `File vượt mức ${MAX_XLSX_BYTES / 1024 / 1024} MB. Sổ 3.000 từ chỉ khoảng 1 MB.` },
    413,
  )

const stalePreview = () =>
  json({ error: 'stale_preview', message: 'Sổ hoặc file đã thay đổi so với lúc xem trước. Hãy xem trước lại.' }, 409)

function issueBody(issues: BookIssue[]) {
  const shown = issues.slice(0, MAX_SHOWN_ISSUES)
  const lines = shown.map((i) => (i.row === null ? i.message : `Dòng ${i.row}: ${i.message}`))
  if (issues.length > shown.length) lines.push(`… và ${issues.length - shown.length} lỗi nữa`)
  return { issueCount: issues.length, issues: shown, issuesText: lines.join('\n') }
}

async function readBook(bytes: ArrayBuffer): Promise<ParsedBook | Response> {
  try {
    const wb = new ExcelJS.Workbook()
    // Strip comments first; ExcelJS fails on some comment parts.
    await wb.xlsx.load((await stripXlsxComments(JSZip, bytes)) as never)
    return parseVocabBook(wb)
  } catch (err) {
    const message = err instanceof BookFormatError
      ? err.message
      : 'Không mở được file. Phải là .xlsx thật (không phải .xls, không phải CSV đổi tên).'
    return json({ error: 'bad_file', message }, 400)
  }
}

// Covers what will be written and what it replaces, so apply writes exactly what was previewed.
async function hashPlan(name: string, words: BookWord[], diff: BookDiff): Promise<string> {
  const canonical = JSON.stringify([name, diff.bookId, diff.bookUpdatedAt, words])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

function dbError(step: string, error: { code?: string }): Response {
  // Only the code: Postgres messages can quote cell contents.
  console.error(`vocab-books ${step} thất bại: ${error.code ?? '?'}`)
  return json({ error: 'db_error', message: 'Đọc hoặc ghi sổ thất bại. Thử lại sau.' }, 500)
}

export async function handleImport(
  req: Request,
  admin: SupabaseClient,
  userId: string,
  apply: boolean,
): Promise<Response> {
  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là form-data.' }, 400)
  }
  const file = form.get('file')
  if (!(file instanceof File)) return json({ error: 'bad_request', message: 'Thiếu file trong form-data.' }, 400)
  if (file.size > MAX_XLSX_BYTES) return fileTooLarge()
  const name = readBookName(form.get('name'))
  if (name === null) return badName()

  // Same pipeline for preview and apply; the client never sends parsed content.
  const book = await readBook(await file.arrayBuffer())
  if (book instanceof Response) return book
  const { words, issues } = validateVocabBook(book.rows)
  if (issues.length > 0) {
    return apply
      ? json({ error: 'invalid_workbook', message: 'File Excel có lỗi.', ...issueBody(issues) }, 400)
      : json({ ok: false, ...issueBody(issues) })
  }

  const { data: diffData, error: diffError } = await admin.rpc('vocab_book_diff', { p_name: name, p_words: words })
  if (diffError) return dbError('diff', diffError)
  const diff = diffData as BookDiff
  const fileHash = await hashPlan(name, words, diff)

  if (!apply) {
    const { bookUpdatedAt: _, ...counts } = diff
    return json({
      ok: true,
      name,
      fileHash,
      wordCount: words.length,
      ...counts,
      ignoredColumns: book.ignoredColumns.slice(0, MAX_SHOWN_COLUMNS),
    })
  }

  // With no word changed, writing can only reorder the book, so a double click is harmless.
  const hasChanges = diff.added + diff.changed + diff.removed > 0
  if (hasChanges && form.get('fileHash') !== fileHash) return stalePreview()

  // Checked again under the book lock: a word edit can land after the diff above.
  const { data, error } = await admin.rpc('vocab_book_apply', {
    p_name: name, p_words: words, p_user_id: userId, p_expected: diff.bookUpdatedAt ?? '',
  })
  if (error?.message?.startsWith('BOOK_STALE')) return stalePreview()
  if (error) return dbError('apply', error)
  const done = data as BookDiff & { bookId: string; created: boolean }
  return json({
    ok: true,
    bookId: done.bookId,
    created: done.created,
    wordCount: words.length,
    added: done.added,
    changed: done.changed,
    removed: done.removed,
    unchanged: done.unchanged,
  })
}
