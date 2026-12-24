import type { ParsedWorkbook, ValidationIssue } from '../../../scripts/lib/exam-import/exam-import-types.ts'
import type { DbExamContent, DbGroup, GroupPair, MatchResult, QuestionPair } from './xlsx-update-types.ts'

const keyOf = (part: number, order: number) => `${part}:${order}`

// Runs after validateExam, so part/order/questionNo/answer are non-null here.
export function matchStructure(wb: ParsedWorkbook, db: DbExamContent): MatchResult {
  const issues: ValidationIssue[] = []
  const dbGroupByKey = new Map(db.groups.map((g) => [keyOf(g.part, g.order_index), g]))
  const dbGroupById = new Map(db.groups.map((g) => [g.id, g]))
  const dbQuestionByNo = new Map(db.questions.map((q) => [q.question_no, q]))
  const fileGroupByKey = new Map(wb.groups.map((g) => [g.groupKey, g]))

  const numbersOf = new Map<string, number[]>()
  for (const q of db.questions) {
    numbersOf.set(q.group_id, [...(numbersOf.get(q.group_id) ?? []), q.question_no])
  }

  const groups: GroupPair[] = []
  const matchedDbIds = new Set<string>()
  for (const g of wb.groups) {
    const part = g.part as number
    const order = g.order as number
    const dbGroup = dbGroupByKey.get(keyOf(part, order))
    if (!dbGroup) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `Part ${part} order ${order} không có trong đề — không thêm/xoá/đổi chỗ nhóm câu được.`,
      })
      continue
    }
    matchedDbIds.add(dbGroup.id)
    const nos = numbersOf.get(dbGroup.id) ?? []
    groups.push({ db: dbGroup, file: g, qFrom: nos.length ? Math.min(...nos) : 0, qTo: nos.length ? Math.max(...nos) : 0 })

    const noContent = g.passageCells.every((c) => c === null)
    if ((part === 6 || part === 7) && noContent && dbGroup.image_url === null) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `Part ${part} order ${order} không có passage trong file và đề cũng không có ảnh.`,
      })
    }
  }

  for (const g of db.groups) {
    if (matchedDbIds.has(g.id)) continue
    const nos = numbersOf.get(g.id) ?? []
    const range = nos.length ? ` (câu ${Math.min(...nos)}–${Math.max(...nos)})` : ''
    issues.push({
      sheet: '(tổng thể)',
      row: null,
      message: `đề có nhóm Part ${g.part} order ${g.order_index}${range} nhưng file không có.`,
    })
  }

  const questions: QuestionPair[] = []
  for (const q of wb.questions) {
    const no = q.questionNo as number
    const dbQuestion = dbQuestionByNo.get(no)
    if (!dbQuestion) {
      issues.push({ sheet: 'Questions', row: q.excelRow, message: `câu ${no} không có trong đề.` })
      continue
    }
    const fileGroup = fileGroupByKey.get(q.groupKey)
    const dbGroup: DbGroup | undefined = dbGroupById.get(dbQuestion.group_id)
    if (
      fileGroup &&
      dbGroup &&
      (fileGroup.part !== dbGroup.part || fileGroup.order !== dbGroup.order_index)
    ) {
      issues.push({
        sheet: 'Questions',
        row: q.excelRow,
        message:
          `câu ${no}: file xếp vào Part ${fileGroup.part} order ${fileGroup.order}, ` +
          `đề xếp vào Part ${dbGroup.part} order ${dbGroup.order_index}.`,
      })
      continue
    }
    questions.push({ db: dbQuestion, file: q })
  }

  return issues.length > 0 ? { ok: false, issues } : { ok: true, pairs: { groups, questions } }
}
