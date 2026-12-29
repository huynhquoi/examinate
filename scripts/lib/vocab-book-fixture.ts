import ExcelJS from 'exceljs'
import { BOOK_COLUMNS, BOOK_FIELDS, BOOK_SHEET, type BookField } from '../../supabase/functions/vocab-books/parse-vocab-book.ts'

export type FixtureRow = Partial<Record<BookField, unknown>>

// Made-up words only: this repo is public and the real books quote exam sentences.
export const fakeRow = (n: number, over: FixtureRow = {}): FixtureRow => ({
  word: `zorvex${n}`,
  pos: 'n',
  level: 'B1',
  ipa_us: '/zɔr/',
  ipa_uk: '/zɔː/',
  meaning: `nghĩa bịa số ${n}`,
  example: `The zorvex${n} is blue.`,
  example_vi: `Cái zorvex${n} màu xanh.`,
  tests_count: 2,
  tests: '1, 3',
  part: 5,
  question_no: 101,
  ...over,
})

export const fakeRows = (count: number): FixtureRow[] => Array.from({ length: count }, (_, i) => fakeRow(i + 1))

export function buildBook(
  rows: FixtureRow[],
  options: { fields?: BookField[]; extraHeaders?: string[]; sheet?: string } = {},
): ExcelJS.Workbook {
  const fields = options.fields ?? BOOK_FIELDS
  const wb = new ExcelJS.Workbook()
  const sheet = wb.addWorksheet(options.sheet ?? BOOK_SHEET)
  sheet.addRow([...fields.map((f) => BOOK_COLUMNS[f]), ...(options.extraHeaders ?? [])])
  for (const row of rows) sheet.addRow(fields.map((f) => row[f] ?? null))
  return wb
}

export async function bookBytes(rows: FixtureRow[]): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array((await buildBook(rows).xlsx.writeBuffer()) as ArrayBuffer)
}
