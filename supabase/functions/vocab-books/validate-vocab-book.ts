import { charLength, normalizeVocabWord, VOCAB_LIMITS } from '../../../src/lib/vocab/vocab-text.ts'
import { BOOK_COLUMNS, BOOK_FIELDS, excerpt, type BookField, type BookRow } from './parse-vocab-book.ts'

export const MAX_BOOK_WORDS = 6000
const MAX_CELL_CHARS = 500
export const BOOK_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const INTEGER_RANGES: Partial<Record<BookField, number>> = { tests_count: 1000, part: 7, question_no: 200 }

export type BookIssue = { row: number | null; message: string }
export type BookWord = { word: string; meaning: string } & Partial<Record<BookField, string | number>>
export type ValidatedBook = { words: BookWord[]; issues: BookIssue[] }

export function readField(field: BookField, text: string): { value: string | number } | { problem: string } {
  const column = BOOK_COLUMNS[field]
  const intMax = INTEGER_RANGES[field]
  if (intMax !== undefined) {
    const n = /^\d+$/.test(text) ? Number(text) : NaN
    return n >= 1 && n <= intMax
      ? { value: n }
      : { problem: `cột "${column}" phải là số nguyên từ 1 đến ${intMax}, đang là "${excerpt(text)}"` }
  }
  if (field === 'level') {
    const level = text.toUpperCase()
    return BOOK_LEVELS.includes(level)
      ? { value: level }
      : { problem: `cột "${column}" phải là một trong ${BOOK_LEVELS.join(', ')}, đang là "${excerpt(text)}"` }
  }
  // Same normalization as student cards: this is how a book word finds its card.
  const value = field === 'word' ? normalizeVocabWord(text) : text
  if (value === '') return { problem: `cột "${column}" không có chữ nào` }
  const max = field === 'word' ? VOCAB_LIMITS.wordMax : field === 'meaning' ? VOCAB_LIMITS.meaningMax : MAX_CELL_CHARS
  const length = charLength(value)
  return length <= max
    ? { value }
    : { problem: `cột "${column}" dài ${length} ký tự, tối đa ${max}: "${excerpt(value)}"` }
}

export function validateVocabBook(rows: BookRow[]): ValidatedBook {
  if (rows.length === 0) return { words: [], issues: [{ row: null, message: 'File không có từ nào.' }] }
  if (rows.length > MAX_BOOK_WORDS) {
    return { words: [], issues: [{ row: null, message: `File có ${rows.length} từ, tối đa ${MAX_BOOK_WORDS} từ mỗi sổ.` }] }
  }

  const issues: BookIssue[] = []
  const words: BookWord[] = []
  const firstRowOf = new Map<string, number>()

  for (const { excelRow, cells } of rows) {
    const out: Partial<Record<BookField, string | number>> = {}
    for (const field of BOOK_FIELDS) {
      const cell = cells[field]
      if (cell?.unreadable) {
        issues.push({ row: excelRow, message: `cột "${BOOK_COLUMNS[field]}" là ngày tháng, công thức lỗi hoặc công thức ra kết quả rỗng, hãy gõ lại dạng chữ (hoặc Paste values)` })
        continue
      }
      if (!cell || cell.text === '') {
        if (field === 'word' || field === 'meaning') issues.push({ row: excelRow, message: `thiếu "${BOOK_COLUMNS[field]}"` })
        continue
      }
      const read = readField(field, cell.text)
      if ('problem' in read) issues.push({ row: excelRow, message: read.problem })
      else out[field] = read.value
    }

    if (out.word !== undefined) {
      const key = String(out.word).toLowerCase()
      const first = firstRowOf.get(key)
      if (first === undefined) firstRowOf.set(key, excelRow)
      else issues.push({ row: excelRow, message: `từ "${excerpt(String(out.word))}" trùng với dòng ${first}` })
    }
    words.push(out as BookWord)
  }
  return { words: issues.length > 0 ? [] : words, issues }
}
