/**
 * Sinh templates/exam-template.xlsx.
 *
 * Sinh bằng code chứ không commit file binary: header phải khớp CHÍNH XÁC với
 * parse-workbook.ts, và một file .xlsx trong repo thì không ai review được khi
 * nó lệch. Sinh từ cùng một hằng số nghĩa là không thể lệch.
 *
 * Chạy: npm run gen:template
 */
import ExcelJS from 'exceljs'
import { mkdirSync } from 'node:fs'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './lib/exam-import/parse-workbook.ts'
import { PART_NUMBERS, PART_SPEC } from '../src/lib/toeic-constants.ts'

const OUT = 'templates/exam-template.xlsx'

const wb = new ExcelJS.Workbook()
wb.creator = 'examinate'

function styleHeader(sheet: ExcelJS.Worksheet, headers: readonly string[]) {
  const row = sheet.getRow(1)
  headers.forEach((h, i) => {
    const cell = row.getCell(i + 1)
    cell.value = h
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
    cell.alignment = { vertical: 'middle' }
    sheet.getColumn(i + 1).width = Math.max(14, h.length + 4)
  })
  row.height = 22
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
}

// ── Sheet Groups ────────────────────────────────────────────────────────────
const groups = wb.addWorksheet('Groups')
styleHeader(groups, GROUPS_HEADER)
groups.getColumn(6).width = 40 // passage_1
groups.getColumn(7).width = 40
groups.getColumn(8).width = 40
groups.getColumn(9).width = 40 // transcript

// ── Sheet Questions ─────────────────────────────────────────────────────────
const questions = wb.addWorksheet('Questions')
styleHeader(questions, QUESTIONS_HEADER)
questions.getColumn(3).width = 44 // question_text
questions.getColumn(10).width = 44 // explanation

// answer_check tô màu khác — nó là cột dễ bị bỏ qua nhất mà lại quan trọng nhất.
const ac = questions.getRow(1).getCell(9)
ac.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } }
questions.getCell('I1').note =
  'Nhập đáp án LẦN 2, ĐỘC LẬP — đừng copy từ cột answer.\n\n' +
  'Đây là biện pháp DUY NHẤT bắt được lỗi sai đáp án. Validator đếm được số câu ' +
  'và format, nhưng một ô ghi B trong khi đúng là C thì nó thấy hoàn toàn hợp lệ, ' +
  'và đề hỏng một cách im lặng.'

// ── Sheet Hướng dẫn ─────────────────────────────────────────────────────────
const guide = wb.addWorksheet('Hướng dẫn')
guide.getColumn(1).width = 10
guide.getColumn(2).width = 12
guide.getColumn(3).width = 12
guide.getColumn(4).width = 12
guide.getColumn(5).width = 14
guide.getColumn(6).width = 30

const rows: (string | number)[][] = [
  ['Hằng số TOEIC — validator đối chiếu theo bảng này'],
  [],
  ['Part', 'Câu', 'Số câu', 'Options', 'Số group', 'Media bắt buộc'],
]
for (const part of PART_NUMBERS) {
  const s = PART_SPEC[part]
  const media = [s.needsAudio ? 'audio' : null, s.needsImage ? 'ảnh' : null]
    .filter(Boolean)
    .join(' + ') || '—'
  rows.push([
    part,
    `${s.from}–${s.to}`,
    s.count,
    s.options,
    s.groups ?? 'thay đổi',
    media,
  ])
}
rows.push(
  [],
  ['LƯU Ý'],
  ['1.', 'Part 2 chỉ có 3 đáp án: opt_d phải để TRỐNG, answer chỉ A/B/C.'],
  ['2.', 'Part 1 và 2 hầu như không có text trên giấy — nội dung nằm trong audio.'],
  ['3.', 'Mỗi Listening part chỉ MỘT file audio, dùng chung cho mọi group của part đó.'],
  ['4.', 'answer_check: nhập lần 2 độc lập. Đừng copy từ answer.'],
  ['5.', 'Part 7 nên crop thành ảnh — layout email/form/bảng mang nghĩa, OCR ra text là mất.'],
  ['6.', 'Chỗ nào không đọc rõ thì để TRỐNG, đừng suy đoán.'],
)
rows.forEach((r, i) => guide.getRow(i + 1).values = r)
guide.getRow(1).font = { bold: true, size: 13 }
guide.getRow(3).font = { bold: true }
guide.getRow(rows.findIndex((r) => r[0] === 'LƯU Ý') + 1).font = { bold: true }

mkdirSync('templates', { recursive: true })
await wb.xlsx.writeFile(OUT)
console.log(`✓ ${OUT}`)
console.log(`  Groups:    ${GROUPS_HEADER.join(', ')}`)
console.log(`  Questions: ${QUESTIONS_HEADER.join(', ')}`)
