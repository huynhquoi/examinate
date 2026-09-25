/**
 * Văn bản đã đánh dấu `[từ]` — hình dạng DUY NHẤT client parse để render + Edge
 * Function chấm điểm, cả khi bộ ô do GV đánh dấu tay lẫn khi tự đục (phase-04.md
 * KI1/KI2). Đóng gói MỘT quy ước: từ cần đục nằm giữa `[` và `]`, phần còn lại là
 * văn bản nguyên vẹn.
 *
 * LIB THUẦN — không React, không DOM, không `@supabase/*`. Test bằng
 * `scripts/verify-dictation-blanks.ts`.
 */
import type { Cloze } from './blank-transcript.ts'

export type MarkedToken =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; word: string; index: number }

/**
 * Tách `markedText` thành các đoạn văn bản thường xen giữa các ô `[từ]`.
 *
 * `index` đánh số LIÊN TỤC 0..N-1 theo thứ tự xuất hiện — cùng quy ước
 * `blank-transcript.ts`. Ngoặc `[` không có `]` đóng khớp: phần còn lại (kể cả dấu
 * `[` đó) được coi là văn bản thường, KHÔNG ném lỗi — dữ liệu đã được
 * `validateTemplate` gác ở đường ghi (trang sửa đề); hàm đọc phải hiền, không sập.
 */
export function parseMarkedText(markedText: string): MarkedToken[] {
  const tokens: MarkedToken[] = []
  let buffer = ''
  let index = 0
  let i = 0

  while (i < markedText.length) {
    if (markedText[i] !== '[') {
      buffer += markedText[i]
      i++
      continue
    }
    const end = markedText.indexOf(']', i + 1)
    if (end === -1) {
      // Không có ']' đóng — phần còn lại là văn bản thường, không đục được nữa.
      buffer += markedText.slice(i)
      break
    }
    if (buffer.length > 0) {
      tokens.push({ kind: 'text', text: buffer })
      buffer = ''
    }
    tokens.push({ kind: 'blank', word: markedText.slice(i + 1, end), index })
    index++
    i = end + 1
  }

  if (buffer.length > 0) tokens.push({ kind: 'text', text: buffer })
  return tokens
}

/** `Cloze` (kết quả `buildCloze`) → chuỗi `markedText` — từ bị đục bọc trong `[ ]`. */
export function clozeToMarkedText(cloze: Cloze): string {
  return cloze.tokens
    .map((t) => (t.kind === 'blank' ? `[${t.word}]` : t.kind === 'gap' ? t.text : t.word))
    .join('')
}

/**
 * Che từ trong mọi ô: `[từ]` → `[]` — bản `dictation-start` gửi cho client LÚC LÀM
 * BÀI. Giữ nguyên số ô, thứ tự ô và phần chữ ngoài ô (đủ để render ô nhập); đáp án
 * chỉ về cùng response của `dictation-submit` (dựng từ snapshot `marked_text`), nên
 * mở tab Network lúc đang làm không thấy được từ bị đục.
 */
export function maskMarkedText(markedText: string): string {
  return parseMarkedText(markedText)
    .map((t) => (t.kind === 'blank' ? '[]' : t.text))
    .join('')
}

/** Bỏ mọi dấu `[`/`]`, giữ nguyên phần chữ bên trong — dùng để đối chiếu với
 *  `transcript` gốc (cảnh báo lệch ở trang sửa đề, KI1). */
export function stripMarks(template: string): string {
  return template.replace(/[[\]]/g, '')
}

/** Số ô `[ ]` hợp lệ trong một mẫu. */
export function countMarks(template: string): number {
  return parseMarkedText(template).filter((t) => t.kind === 'blank').length
}

/**
 * Validate cú pháp một mẫu GV gõ tay: ngoặc cân, không lồng, không ô rỗng.
 *
 * Mảng RỖNG = hợp lệ. KHÔNG kiểm "có ít nhất một ô" ở đây — mẫu 0 ô là hợp lệ về
 * CÚ PHÁP (một chuỗi không có `[ ]` nào); luật "phải có ít nhất một ô nếu GV đã
 * nhập gì đó" là luật NGHIỆP VỤ của trang sửa đề
 * (`supabase/functions/edit-exam/validate-group-edit.ts`), không phải của hàm này.
 */
export function validateTemplate(template: string): string[] {
  const issues: string[] = []
  let depth = 0

  for (const ch of template) {
    if (ch === '[') {
      depth++
      if (depth > 1) {
        issues.push('Ngoặc lồng nhau — không được mở "[" thứ hai trước khi đóng "]" của ô trước.')
      }
    } else if (ch === ']') {
      if (depth === 0) issues.push('Có dấu "]" không có "[" mở tương ứng trước đó.')
      else depth--
    }
  }
  if (depth > 0) issues.push('Thiếu dấu "]" đóng — số "[" và "]" không khớp nhau.')

  for (const token of parseMarkedText(template)) {
    if (token.kind === 'blank' && token.word.trim() === '') {
      issues.push('Có ô "[ ]" rỗng — xoá cặp ngoặc đó hoặc điền từ vào bên trong.')
    }
  }

  return [...new Set(issues)]
}
