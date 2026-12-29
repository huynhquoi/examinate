import {
  BOOK_COLUMNS,
  BOOK_FIELDS,
  BOOK_SHEET,
  type BookField,
} from '../../../supabase/functions/vocab-books/parse-vocab-book.ts'

type ExcelJSLike = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new (): any
}

// Made-up sentence: this file is public, so never paste a row from a real book.
const SAMPLE: Record<BookField, string | number> = {
  word: 'umbrella',
  pos: 'n',
  level: 'A1',
  ipa_us: '/ʌmˈbrelə/',
  ipa_uk: '/ʌmˈbrelə/',
  meaning: 'cái ô, cái dù',
  example: 'My green umbrella is behind the piano.',
  example_vi: 'Cái ô xanh của tôi ở sau cây đàn piano.',
  collocations: 'open an umbrella: mở ô',
  synonyms: '',
  antonyms: '',
  family: '',
  tip: 'Dòng này là ví dụ, xoá đi rồi nhập từ thật.',
  tests_count: 2,
  tests: 'Test 1, Test 2',
  part: 1,
  question_no: 3,
}

const HEADER_NOTES: Partial<Record<BookField, string>> = {
  word: 'BẮT BUỘC, không trùng trong cùng một sổ.',
  meaning: 'BẮT BUỘC.',
  level: 'A1, A2, B1, B2, C1 hoặc C2. Để trống được.',
  tests_count: 'Số đề có từ này, dùng để lọc "từ hay gặp".',
  part: 'Part của câu ví dụ, từ 1 đến 7.',
  question_no: 'Số câu của câu ví dụ, từ 1 đến 200.',
}

const WIDE: readonly BookField[] = ['meaning', 'example', 'example_vi', 'collocations', 'family', 'tip']

export function buildVocabBookTemplate(ExcelJS: ExcelJSLike) {
  const wb = new ExcelJS()
  wb.creator = 'examinate'
  const sheet = wb.addWorksheet(BOOK_SHEET, { views: [{ state: 'frozen', ySplit: 1 }] })
  BOOK_FIELDS.forEach((field, i) => {
    const cell = sheet.getRow(1).getCell(i + 1)
    cell.value = BOOK_COLUMNS[field]
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
    if (HEADER_NOTES[field]) cell.note = HEADER_NOTES[field]
    sheet.getColumn(i + 1).width = WIDE.includes(field) ? 36 : 14
    sheet.getRow(2).getCell(i + 1).value = SAMPLE[field] === '' ? null : SAMPLE[field]
  })
  sheet.getRow(2).alignment = { vertical: 'top', wrapText: true }
  return wb
}
