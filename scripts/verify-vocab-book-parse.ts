import ExcelJS from 'exceljs'
import type { WorkbookLike } from './lib/exam-import/parse-workbook.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildVocabBookTemplate } from './lib/vocab-book/build-vocab-book-template.ts'
import { buildBook, fakeRow, fakeRows, type FixtureRow } from './lib/vocab-book-fixture.ts'
import { BOOK_FIELDS, BookFormatError, excerpt, parseVocabBook } from '../supabase/functions/vocab-books/parse-vocab-book.ts'
import { MAX_BOOK_WORDS, validateVocabBook } from '../supabase/functions/vocab-books/validate-vocab-book.ts'

const h = makeHarness()
const want = h.want

// Round-trip through real xlsx bytes so cell types are what ExcelJS reads, not what we wrote.
async function parse(wb: ExcelJS.Workbook) {
  const back = new ExcelJS.Workbook()
  await back.xlsx.load((await wb.xlsx.writeBuffer()) as never)
  return parseVocabBook(back as unknown as WorkbookLike)
}
const check = async (rows: FixtureRow[]) => validateVocabBook((await parse(buildBook(rows))).rows)

async function formatError(wb: ExcelJS.Workbook): Promise<string> {
  try {
    await parse(wb)
    return ''
  } catch (err) {
    return err instanceof BookFormatError ? err.message : `LỖI LẠ ${String(err)}`
  }
}

async function wantIssue(label: string, over: FixtureRow, fragment: string) {
  const r = await check([fakeRow(1), fakeRow(2, over)])
  const only = r.issues.length === 1 ? r.issues[0] : null
  want(only?.row === 3 && only.message.includes(fragment) && r.words.length === 0, label, JSON.stringify(r.issues))
}

console.log('\n══ đọc file ══')
{
  const r = await check(fakeRows(3))
  want(r.issues.length === 0 && r.words.length === 3, 'file đúng → 3 từ, 0 lỗi', JSON.stringify(r.issues))
  want(r.words[0].tests_count === 2 && r.words[0].part === 5 && r.words[0].tests === '1, 3', 'số ra số, chữ ra chữ')
  want(!('tip' in r.words[0]), 'ô trống không có trong payload')

  const reversed = await parse(buildBook(fakeRows(2), { fields: [...BOOK_FIELDS].reverse() }))
  want(reversed.rows[0].cells.word?.text === 'zorvex1', 'tìm cột theo tiêu đề, đảo thứ tự cột vẫn đúng')

  const minimal = await parse(buildBook(fakeRows(2), { fields: ['word', 'meaning'], extraHeaders: ['Ghi chú riêng'] }))
  want(validateVocabBook(minimal.rows).words.length === 2, 'chỉ cần cột Từ và Nghĩa')
  want(minimal.ignoredColumns.join() === 'Ghi chú riêng', 'cột lạ được báo là bỏ qua', minimal.ignoredColumns.join())

  const other = await parse(buildBook(fakeRows(1), { sheet: 'Sheet1' }))
  want(other.rows.length === 1, 'sheet tên khác → đọc sheet đầu tiên')

  const gap = await check([fakeRow(1), {}, fakeRow(3, { word: '' })])
  want(gap.issues.length === 1 && gap.issues[0].row === 4, 'dòng trống bỏ qua, số dòng Excel vẫn đúng', JSON.stringify(gap.issues))
}

console.log('\n══ sai tiêu đề ══')
want((await formatError(buildBook(fakeRows(1), { fields: ['word', 'pos'] }))).includes('"Nghĩa"'), 'thiếu cột Nghĩa → nêu tên cột')
want((await formatError(buildBook(fakeRows(1), { extraHeaders: ['từ'] }))).includes('hai lần'), 'trùng cột Từ → lỗi')
want((await formatError(new ExcelJS.Workbook())) !== '', 'file không có sheet → lỗi')

console.log('\n══ từng loại lỗi, kèm số dòng ══')
await wantIssue('thiếu từ', { word: '' }, 'thiếu "Từ"')
await wantIssue('thiếu nghĩa', { meaning: null }, 'thiếu "Nghĩa"')
await wantIssue('từ chỉ có dấu câu', { word: '...' }, 'không có chữ nào')
await wantIssue('từ dài 61', { word: 'z'.repeat(61) }, '61 ký tự, tối đa 60')
await wantIssue('nghĩa dài 301', { meaning: 'n'.repeat(301) }, 'tối đa 300')
await wantIssue('câu ví dụ dài 501', { example: 'e'.repeat(501) }, 'tối đa 500')
await wantIssue('cấp độ D1', { level: 'D1' }, 'A1, A2')
await wantIssue('Part 8', { part: 8 }, 'từ 1 đến 7')
await wantIssue('Câu 201', { question_no: 201 }, 'từ 1 đến 200')
await wantIssue('Số đề gặp 0', { tests_count: 0 }, 'số nguyên')
await wantIssue('Số đề gặp 1.5', { tests_count: 1.5 }, 'số nguyên')
await wantIssue('ô bị Excel đổi thành ngày', { tests: new Date('2026-01-03') }, 'ngày tháng')
await wantIssue('ô công thức lỗi', { meaning: { formula: 'A1/0', result: { error: '#DIV/0!' } } }, 'công thức lỗi')
await wantIssue('công thức không có kết quả', { tip: { formula: 'IFERROR(A1,"")' } }, 'kết quả rỗng')
await wantIssue('trùng từ, khác hoa thường', { word: 'ZORVEX1' }, 'trùng với dòng 2')
await wantIssue('trùng từ sau khi chuẩn hoá', { word: '\u00a0zorvex1.' }, 'trùng với dòng 2')

console.log('\n══ giá trị biên và định dạng ô ══')
{
  const r = await check([
    fakeRow(1, { word: 'z'.repeat(60), meaning: 'n'.repeat(300), example: '😀'.repeat(500), level: 'c2' }),
    fakeRow(2, { word: { richText: [{ text: 'glim' }, { text: 'dor' }] } }),
    fakeRow(3, { word: { formula: '"a"&"b"', result: 'plondar' } }),
    fakeRow(4, { word: { text: 'quibnar', hyperlink: 'https://example.com' } }),
    fakeRow(5, { word: 'fex\u00a0 lorn' }),
  ])
  want(r.issues.length === 0, 'đúng trần độ dài (đếm theo ký tự) vẫn nhận', JSON.stringify(r.issues))
  want(r.words[0]?.level === 'C2', 'cấp độ viết thường → viết hoa')
  want(r.words.slice(1).map((w) => w.word).join() === 'glimdor,plondar,quibnar,fex lorn', 'chữ nhiều định dạng, công thức, link, dấu cách lạ')
}

console.log('\n══ giới hạn ══')
want(validateVocabBook([]).issues.length === 1, 'không có từ nào → lỗi')
{
  const row = (n: number) => ({
    excelRow: n + 2,
    cells: { word: { text: `zorvex${n}`, unreadable: false }, meaning: { text: 'bịa', unreadable: false } },
  })
  const rows = Array.from({ length: MAX_BOOK_WORDS + 1 }, (_, n) => row(n))
  want(validateVocabBook(rows.slice(0, MAX_BOOK_WORDS)).words.length === MAX_BOOK_WORDS, `${MAX_BOOK_WORDS} từ → nhận`)
  want(validateVocabBook(rows).issues[0]?.row === null, `${MAX_BOOK_WORDS + 1} từ → một lỗi chung`)
}
want([...excerpt('x'.repeat(100))].length === 40, 'trích ô sai tối đa 40 ký tự')

console.log('\n══ file mẫu tải về ══')
{
  const parsed = await parse(buildVocabBookTemplate(ExcelJS.Workbook))
  const r = validateVocabBook(parsed.rows)
  want(r.issues.length === 0 && r.words.length === 1, 'file mẫu nhập được ngay', JSON.stringify(r.issues))
  want(parsed.ignoredColumns.length === 0 && Object.keys(parsed.rows[0].cells).length === BOOK_FIELDS.length, 'file mẫu đủ mọi cột')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('đọc và kiểm tra file sổ từ vựng đúng'))
