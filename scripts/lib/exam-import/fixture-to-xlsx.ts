import ExcelJS from 'exceljs'
import type { ParsedWorkbook } from './exam-import-types.ts'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './parse-workbook.ts'

export async function fixtureToXlsx(
  fx: ParsedWorkbook,
  groupsHeader: readonly string[] = GROUPS_HEADER,
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  const gs = wb.addWorksheet('Groups')
  gs.getRow(1).values = [...groupsHeader]
  for (const g of fx.groups) {
    gs.getRow(g.excelRow).values = [
      g.groupKey, g.part, g.order, g.audioFile, g.imageFile,
      g.passageCells[0], g.passageCells[1], g.passageCells[2], g.transcript,
    ]
  }
  const qs = wb.addWorksheet('Questions')
  qs.getRow(1).values = [...QUESTIONS_HEADER]
  for (const q of fx.questions) {
    qs.getRow(q.excelRow).values = [
      q.groupKey, q.questionNo, q.questionText,
      q.optA, q.optB, q.optC, q.optD, q.answer, q.answerCheck, q.explanation,
    ]
  }
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer)
}
