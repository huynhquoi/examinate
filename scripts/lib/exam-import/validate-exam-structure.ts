/**
 * Luật validate ở mức CẤU TRÚC đề — những thứ chỉ thấy được khi xem cả 200 câu.
 *
 * Luật từng câu nằm ở validate-question-rows.ts.
 *
 * Tất cả trả về `ValidationIssue[]`, không throw: GV cần thấy MỌI lỗi trong một
 * lần chạy để sửa một lượt, không phải sửa từng lỗi rồi chạy lại 30 lần.
 */
import {
  PART_NUMBERS,
  PART_SPEC,
  TOTAL_QUESTIONS,
  partForQuestionNo,
} from '../../../src/lib/toeic-constants.ts'
import type { GroupRow, QuestionRow, ValidationIssue } from './exam-import-types.ts'

/** group_key trùng nhau → không nối được 2 sheet một cách xác định. */
export function checkGroupKeysUnique(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const seen = new Map<string, number>()
  for (const g of groups) {
    if (g.groupKey === '') {
      issues.push({ sheet: 'Groups', row: g.excelRow, message: 'group_key rỗng' })
      continue
    }
    const first = seen.get(g.groupKey)
    if (first !== undefined) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `group_key "${g.groupKey}" trùng với dòng ${first}`,
      })
    } else {
      seen.set(g.groupKey, g.excelRow)
    }
  }
  return issues
}

/** Câu trỏ tới group không tồn tại, và group không có câu nào. */
export function checkGroupLinkage(groups: GroupRow[], questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const groupKeys = new Set(groups.map((g) => g.groupKey))
  const usedKeys = new Set<string>()

  for (const q of questions) {
    if (q.groupKey === '') {
      issues.push({ sheet: 'Questions', row: q.excelRow, message: 'group_key rỗng' })
      continue
    }
    usedKeys.add(q.groupKey)
    if (!groupKeys.has(q.groupKey)) {
      issues.push({
        sheet: 'Questions',
        row: q.excelRow,
        message: `group_key "${q.groupKey}" không có ở sheet Groups`,
      })
    }
  }

  for (const g of groups) {
    if (g.groupKey !== '' && !usedKeys.has(g.groupKey)) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `group "${g.groupKey}" không có câu hỏi nào trỏ tới`,
      })
    }
  }
  return issues
}

/** Số câu phải liên tục 1→200: không thiếu, không trùng. */
export function checkQuestionNumbering(questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const byNo = new Map<number, number>()

  for (const q of questions) {
    if (q.questionNo === null) {
      issues.push({ sheet: 'Questions', row: q.excelRow, message: 'question_no rỗng hoặc không phải số nguyên' })
      continue
    }
    if (q.questionNo < 1 || q.questionNo > TOTAL_QUESTIONS) {
      issues.push({
        sheet: 'Questions',
        row: q.excelRow,
        message: `question_no ${q.questionNo} ngoài dải 1–${TOTAL_QUESTIONS}`,
      })
      continue
    }
    const first = byNo.get(q.questionNo)
    if (first !== undefined) {
      issues.push({
        sheet: 'Questions',
        row: q.excelRow,
        message: `question_no ${q.questionNo} trùng với dòng ${first}`,
      })
    } else {
      byNo.set(q.questionNo, q.excelRow)
    }
  }

  const missing: number[] = []
  for (let n = 1; n <= TOTAL_QUESTIONS; n++) if (!byNo.has(n)) missing.push(n)
  if (missing.length > 0) {
    issues.push({
      sheet: '(tổng thể)',
      row: null,
      message: `thiếu ${missing.length} câu: ${summariseRanges(missing)}`,
    })
  }
  return issues
}

/** Số câu và số group mỗi part phải khớp bảng §3. */
export function checkPartCounts(groups: GroupRow[], questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const groupByKey = new Map(groups.map((g) => [g.groupKey, g]))

  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]

    // Đếm theo question_no (xác định), KHÔNG theo cột `part` do người nhập khai.
    const inPart = questions.filter(
      (q) => q.questionNo !== null && partForQuestionNo(q.questionNo) === part,
    )
    if (inPart.length !== spec.count) {
      issues.push({
        sheet: '(tổng thể)',
        row: null,
        message: `Part ${part}: có ${inPart.length} câu, cần ${spec.count} (câu ${spec.from}–${spec.to})`,
      })
    }

    const keysInPart = new Set(inPart.map((q) => q.groupKey).filter((k) => groupByKey.has(k)))
    if (spec.groups !== null && keysInPart.size !== spec.groups) {
      issues.push({
        sheet: '(tổng thể)',
        row: null,
        message: `Part ${part}: có ${keysInPart.size} group, cần ${spec.groups}`,
      })
    }

    if (spec.perGroup !== null) {
      for (const key of keysInPart) {
        const n = inPart.filter((q) => q.groupKey === key).length
        if (n !== spec.perGroup) {
          const g = groupByKey.get(key)
          issues.push({
            sheet: 'Groups',
            row: g?.excelRow ?? null,
            message: `group "${key}" (Part ${part}) có ${n} câu, cần ${spec.perGroup}`,
          })
        }
      }
    }
  }
  return issues
}

/** Cột `part` ở sheet Groups phải khớp part suy ra từ số câu của group đó. */
export function checkDeclaredPartMatchesQuestions(
  groups: GroupRow[],
  questions: QuestionRow[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const g of groups) {
    if (g.part === null) {
      issues.push({ sheet: 'Groups', row: g.excelRow, message: 'part rỗng hoặc không phải số nguyên' })
      continue
    }
    if (g.part < 1 || g.part > 7) {
      issues.push({ sheet: 'Groups', row: g.excelRow, message: `part ${g.part} ngoài dải 1–7` })
      continue
    }
    const derived = new Set(
      questions
        .filter((q) => q.groupKey === g.groupKey && q.questionNo !== null)
        .map((q) => partForQuestionNo(q.questionNo as number))
        .filter((p): p is NonNullable<typeof p> => p !== null),
    )
    if (derived.size > 1) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `group "${g.groupKey}" chứa câu thuộc nhiều part khác nhau: ${[...derived].join(', ')}`,
      })
    } else if (derived.size === 1 && !derived.has(g.part as never)) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `khai part ${g.part} nhưng số câu của group thuộc Part ${[...derived][0]}`,
      })
    }
  }
  return issues
}

/** `order` phải có, không âm, và không trùng trong cùng một part. */
export function checkOrderIndex(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const seen = new Map<string, number>()
  for (const g of groups) {
    if (g.order === null) {
      issues.push({ sheet: 'Groups', row: g.excelRow, message: 'order rỗng hoặc không phải số nguyên' })
      continue
    }
    // DB có `check (order_index >= 0)`. Không kiểm ở đây thì lỗi rơi xuống Postgres
    // và GV nhận một message không có số dòng Excel — không sửa được.
    if (g.order < 0) {
      issues.push({ sheet: 'Groups', row: g.excelRow, message: `order = ${g.order}, phải >= 0` })
      continue
    }
    const k = `${g.part}:${g.order}`
    const first = seen.get(k)
    if (first !== undefined) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: `Part ${g.part} đã có order ${g.order} ở dòng ${first}`,
      })
    } else {
      seen.set(k, g.excelRow)
    }
  }
  return issues
}

/** "1, 2, 5–9, 12" — gọn hơn liệt kê 40 số. */
function summariseRanges(nums: number[]): string {
  const parts: string[] = []
  let start = nums[0]
  let prev = nums[0]
  for (const n of nums.slice(1)) {
    if (n === prev + 1) { prev = n; continue }
    parts.push(start === prev ? `${start}` : `${start}–${prev}`)
    start = n
    prev = n
  }
  parts.push(start === prev ? `${start}` : `${start}–${prev}`)
  return parts.join(', ')
}
