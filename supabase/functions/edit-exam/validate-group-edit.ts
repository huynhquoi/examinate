import { countMarks, validateTemplate } from '../../../src/lib/dictation/marked-text.ts'
import { PART_SPEC, partForQuestionNo, validAnswersForPart } from '../../../src/lib/toeic-constants.ts'

export type EditQuestion = {
  id: string
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
  correct_answer: string
  explanation: string | null
}

export function validateGroupEdit(questions: EditQuestion[]): string[] {
  const issues: string[] = []

  for (const q of questions) {
    const part = partForQuestionNo(q.question_no)
    if (part === null) {
      issues.push(`Câu ${q.question_no}: số câu ngoài dải 1–200.`)
      continue
    }

    const valid = validAnswersForPart(part)
    if (!valid.includes(q.correct_answer)) {
      issues.push(
        `Câu ${q.question_no} (Part ${part}): đáp án "${q.correct_answer}" không hợp lệ — ` +
          `chỉ nhận ${valid.join('/')}.`,
      )
    }

    if (part < 3) continue

    const spec = PART_SPEC[part]
    const cells: [string, string | null][] = [
      ['A', q.option_a],
      ['B', q.option_b],
      ['C', q.option_c],
    ]
    if (spec.options === 4) cells.push(['D', q.option_d])

    for (const [label, value] of cells) {
      if (value === null || value.trim() === '') {
        issues.push(`Câu ${q.question_no} (Part ${part}): đáp án ${label} bị bỏ trống.`)
      }
    }
  }

  return issues
}

export function validateDictationTemplate(template: string | null, part: number | undefined): string[] {
  if (template === null) return []

  const syntaxIssues = validateTemplate(template)
  if (syntaxIssues.length > 0) return syntaxIssues.map((i) => `Mẫu đục lỗ: ${i}`)

  if (part === undefined || part < 1 || part > 4) {
    return ['Mẫu đục lỗ chỉ áp dụng cho Part 1–4 (phần Nghe).']
  }
  if (countMarks(template) === 0) {
    return [
      'Mẫu đục lỗ chưa đánh dấu từ nào — dùng dấu ngoặc vuông quanh từ cần đục ' +
        '(vd. "The [meeting] was moved."), hoặc xoá trắng để hệ thống tự đục.',
    ]
  }
  return []
}
