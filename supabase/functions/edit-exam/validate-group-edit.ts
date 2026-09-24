/**
 * Luật validate cho ĐƯỜNG SỬA. Không dùng lại validator của importer — lý do bên dưới.
 *
 * ─── VÌ SAO KHÔNG DÙNG LẠI `validate-question-rows.ts` ─────────────────────
 *
 * Nhìn qua thì `checkAnswers`/`checkOptions` đúng là luật cần. Nhưng chúng gắn chặt
 * với mô hình EXCEL:
 *
 *   · `excelRow` — số dòng trong file. Trang sửa không có file, không có dòng.
 *   · `answerCheck` — cột nhập đáp án LẦN HAI để đối chiếu. Trang sửa không có
 *     ô thứ hai, nên `checkAnswers` sẽ báo "answer_check rỗng" cho MỌI câu.
 *   · Thông điệp lỗi nói "sheet Questions, dòng 47" — vô nghĩa với người đang
 *     nhìn câu 101 trên màn hình.
 *
 * Ép dùng lại là ép một hình dạng không vừa, rồi phải bịa dữ liệu giả để nó chạy.
 * Thứ ĐÁNG dùng lại là HẰNG SỐ — `PART_SPEC` / `partForQuestionNo` /
 * `validAnswersForPart` là nguồn sự thật của §3, và file này import chúng.
 *
 * ─── LUẬT NÀO Ở ĐÂY, LUẬT NÀO Ở DB ─────────────────────────────────────────
 *
 * DB đã cưỡng chế (CHECK, không bypass được):
 *   · `correct_answer in (A,B,C,D)`
 *   · Part 2: `option_d is null` và đáp án ∈ A/B/C
 *   · Part ≥ 3: đáp án phải trỏ tới option CÓ NỘI DUNG
 *   · audio chỉ Part 1–4, và có audio thì phải có duration
 *
 * File này bắt thứ DB KHÔNG bắt: option rỗng ở part cần đủ 4 lựa chọn nhưng đáp án
 * lại trỏ vào ô khác. Ví dụ: xoá trắng `option_b` của câu Part 5 có đáp án A — DB
 * cho qua (đáp án A vẫn có nội dung), học sinh thấy một lựa chọn trống.
 */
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

/** Thông điệp tiếng Việt kèm SỐ CÂU — thứ GV đang nhìn trên màn hình. */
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

    // Part 1 và 2 hầu như không có text trên giấy — nội dung nằm trong audio (§3).
    // Nên KHÔNG đòi option ở hai part đó, đúng như importer.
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

/**
 * Validate `dictation_template` (phase 04) — luật NGHIỆP VỤ đứng TRƯỚC CHECK ở DB
 * (`question_groups_dictation_listening_only`), để trả câu tiếng Việt rõ ràng thay
 * vì để RPC ném CHECK violation thô.
 *
 * `template === null` (ô để trống) → luôn hợp lệ, MỌI part — đó là "chưa đánh dấu,
 * để hệ thống tự đục", không phải lỗi.
 *
 * `part` KHÔNG rõ (client quên gửi) → coi như sai, không đoán: một trường thiếu
 * không được phép làm ngơ luật Part 1-4.
 */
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
