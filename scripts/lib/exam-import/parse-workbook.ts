/**
 * Đọc file Excel 2 sheet → object, GIỮ NGUYÊN số dòng gốc.
 *
 * Parser này cố ý KHÔNG validate gì — nó chỉ đọc và chuẩn hoá kiểu. Mọi luật
 * nằm ở validate-exam.ts. Tách ra để test được validator mà không cần file
 * Excel thật.
 *
 * Ô rỗng luôn thành `null`, không thành `''`. Phân biệt "không có" với "chuỗi
 * rỗng" là điều kiện để kiểm `option_d` phải NULL ở Part 2.
 */
import ExcelJS from 'exceljs'
import type { GroupRow, ParsedWorkbook, QuestionRow } from './exam-import-types.ts'

/** Header bắt buộc, đúng thứ tự. Lệch là từ chối ngay — đọc lệch cột thì mọi luật sau đều vô nghĩa. */
export const GROUPS_HEADER = [
  'group_key', 'part', 'order', 'audio_file', 'image_file',
  'passage_1', 'passage_2', 'passage_3', 'transcript',
] as const

export const QUESTIONS_HEADER = [
  'group_key', 'question_no', 'question_text',
  'opt_a', 'opt_b', 'opt_c', 'opt_d',
  'answer', 'answer_check', 'explanation',
] as const

export class WorkbookFormatError extends Error {}

/** Ô → string đã trim, hoặc null. ExcelJS trả nhiều kiểu tuỳ nội dung ô. */
function cellText(cell: ExcelJS.Cell | undefined): string | null {
  if (!cell) return null
  const v = cell.value
  if (v === null || v === undefined) return null
  if (typeof v === 'object') {
    // Rich text, hyperlink, formula result…
    if ('richText' in v && Array.isArray(v.richText)) {
      const s = v.richText.map((r) => r.text).join('').trim()
      return s === '' ? null : s
    }
    if ('text' in v && typeof v.text === 'string') {
      const s = v.text.trim()
      return s === '' ? null : s
    }
    if ('result' in v) return cellTextFromPrimitive(v.result)
    return null
  }
  return cellTextFromPrimitive(v)
}

function cellTextFromPrimitive(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

/** Ô → số nguyên, hoặc null nếu rỗng/không phải số. */
function cellInt(cell: ExcelJS.Cell | undefined): number | null {
  const s = cellText(cell)
  if (s === null) return null
  const n = Number(s)
  return Number.isInteger(n) ? n : null
}

function assertHeader(
  sheet: ExcelJS.Worksheet,
  expected: readonly string[],
  sheetName: string,
): void {
  const actual = expected.map((_, i) =>
    (cellText(sheet.getRow(1).getCell(i + 1)) ?? '').toLowerCase().replace(/\s+/g, '_'),
  )
  const mismatch = expected.findIndex((exp, i) => actual[i] !== exp)
  if (mismatch !== -1) {
    throw new WorkbookFormatError(
      `Sheet "${sheetName}" sai header ở cột ${mismatch + 1}: ` +
        `cần "${expected[mismatch]}", nhận "${actual[mismatch] || '(rỗng)'}".\n` +
        `Header đúng: ${expected.join(', ')}\n` +
        `Dùng templates/exam-template.xlsx (sinh bằng: npm run gen:template).`,
    )
  }
}

/** Hàng trống hoàn toàn thì bỏ qua — Excel hay để lại hàng rỗng ở cuối. */
function isBlankRow(row: ExcelJS.Row, colCount: number): boolean {
  for (let c = 1; c <= colCount; c++) {
    if (cellText(row.getCell(c)) !== null) return false
  }
  return true
}

export async function parseWorkbook(filePath: string): Promise<ParsedWorkbook> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(filePath)

  const groupsSheet = wb.getWorksheet('Groups')
  const questionsSheet = wb.getWorksheet('Questions')
  if (!groupsSheet || !questionsSheet) {
    const found = wb.worksheets.map((w) => `"${w.name}"`).join(', ') || '(không có sheet nào)'
    throw new WorkbookFormatError(
      `File phải có đúng 2 sheet tên "Groups" và "Questions". Tìm thấy: ${found}.`,
    )
  }

  assertHeader(groupsSheet, GROUPS_HEADER, 'Groups')
  assertHeader(questionsSheet, QUESTIONS_HEADER, 'Questions')

  const groups: GroupRow[] = []
  groupsSheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || isBlankRow(row, GROUPS_HEADER.length)) return
    groups.push({
      excelRow: rowNumber,
      groupKey: cellText(row.getCell(1)) ?? '',
      part: cellInt(row.getCell(2)),
      order: cellInt(row.getCell(3)),
      audioFile: cellText(row.getCell(4)),
      imageFile: cellText(row.getCell(5)),
      // passage_1, passage_2, passage_3 — giữ null để validator thấy khoảng trống.
      passageCells: [6, 7, 8].map((col) => cellText(row.getCell(col))),
      transcript: cellText(row.getCell(9)),
    })
  })

  const questions: QuestionRow[] = []
  questionsSheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || isBlankRow(row, QUESTIONS_HEADER.length)) return
    questions.push({
      excelRow: rowNumber,
      groupKey: cellText(row.getCell(1)) ?? '',
      questionNo: cellInt(row.getCell(2)),
      questionText: cellText(row.getCell(3)),
      optA: cellText(row.getCell(4)),
      optB: cellText(row.getCell(5)),
      optC: cellText(row.getCell(6)),
      optD: cellText(row.getCell(7)),
      answer: cellText(row.getCell(8))?.toUpperCase() ?? null,
      answerCheck: cellText(row.getCell(9))?.toUpperCase() ?? null,
      explanation: cellText(row.getCell(10)),
    })
  })

  return { groups, questions }
}
