import type { WorkbookLike } from '../../../scripts/lib/exam-import/parse-workbook.ts'
import { collapseSpaces } from '../../../src/lib/vocab/vocab-text.ts'

export const BOOK_COLUMNS = {
  word: 'Từ',
  pos: 'Loại từ',
  level: 'Cấp độ',
  ipa_us: 'Phiên âm US',
  ipa_uk: 'Phiên âm UK',
  meaning: 'Nghĩa',
  example: 'Câu ví dụ',
  example_vi: 'Dịch ví dụ',
  collocations: 'Cụm từ',
  synonyms: 'Đồng nghĩa',
  antonyms: 'Trái nghĩa',
  family: 'Họ từ',
  tip: 'Mẹo TOEIC',
  tests_count: 'Số đề gặp',
  tests: 'Đề',
  part: 'Part',
  question_no: 'Câu',
} as const
export type BookField = keyof typeof BOOK_COLUMNS

export const BOOK_FIELDS = Object.keys(BOOK_COLUMNS) as BookField[]
export const BOOK_SHEET = 'Sổ từ vựng'
const REQUIRED: readonly BookField[] = ['word', 'meaning']
const EXCERPT_MAX = 40

// unreadable = formula error, uncached formula or a cell Excel turned into a date.
export type BookCell = { text: string; unreadable: boolean }
export type BookRow = { excelRow: number; cells: Partial<Record<BookField, BookCell>> }
export type ParsedBook = { rows: BookRow[]; ignoredColumns: string[] }

export class BookFormatError extends Error {}

export function excerpt(text: string): string {
  const chars = [...collapseSpaces(text)]
  return chars.length <= EXCERPT_MAX ? chars.join('') : `${chars.slice(0, EXCERPT_MAX - 1).join('')}…`
}

const UNREADABLE: BookCell = { text: '', unreadable: true }

function readCell(value: unknown): BookCell {
  if (value === null || value === undefined) return { text: '', unreadable: false }
  if (value instanceof Date) return UNREADABLE
  if (typeof value !== 'object') return { text: String(value).normalize('NFC').trim(), unreadable: false }
  if ('richText' in value && Array.isArray(value.richText)) {
    return readCell(value.richText.map((r: { text: string }) => r.text).join(''))
  }
  // Hyperlink cells keep their label in `text`, which may itself be rich text.
  if ('text' in value) return readCell(value.text)
  if ('result' in value && value.result !== undefined) return readCell(value.result)
  return UNREADABLE
}

const headerKey = (text: string) => collapseSpaces(text).toLowerCase()
const FIELD_BY_HEADER = new Map(BOOK_FIELDS.map((f) => [headerKey(BOOK_COLUMNS[f]), f]))

type Sheet = NonNullable<ReturnType<WorkbookLike['getWorksheet']>>

function readHeader(sheet: Sheet, columnCount: number) {
  const columns = new Map<BookField, number>()
  const ignoredColumns: string[] = []
  for (let col = 1; col <= columnCount; col++) {
    const { text } = readCell(sheet.getRow(1).getCell(col).value)
    if (text === '') continue
    const field = FIELD_BY_HEADER.get(headerKey(text))
    if (!field) {
      ignoredColumns.push(excerpt(text))
      continue
    }
    if (columns.has(field)) throw new BookFormatError(`Cột "${BOOK_COLUMNS[field]}" có hai lần ở dòng tiêu đề.`)
    columns.set(field, col)
  }
  const missing = REQUIRED.filter((f) => !columns.has(f)).map((f) => `"${BOOK_COLUMNS[f]}"`)
  if (missing.length > 0) {
    throw new BookFormatError(`Dòng 1 phải là tiêu đề cột. Thiếu cột bắt buộc: ${missing.join(', ')}.`)
  }
  return { columns, ignoredColumns }
}

export function parseVocabBook(wb: WorkbookLike): ParsedBook {
  const name = wb.worksheets.some((w) => w.name === BOOK_SHEET) ? BOOK_SHEET : wb.worksheets[0]?.name
  const sheet = name === undefined ? undefined : wb.getWorksheet(name)
  if (!sheet) throw new BookFormatError('File không có sheet nào.')

  const { columnCount } = sheet as unknown as { columnCount: number }
  const { columns, ignoredColumns } = readHeader(sheet, columnCount)

  const rows: BookRow[] = []
  sheet.eachRow((row, excelRow) => {
    if (excelRow === 1) return
    const cells: BookRow['cells'] = {}
    let blank = true
    for (const [field, col] of columns) {
      const cell = readCell(row.getCell(col).value)
      if (cell.text !== '' || cell.unreadable) blank = false
      cells[field] = cell
    }
    if (!blank) rows.push({ excelRow, cells })
  })
  return { rows, ignoredColumns }
}
