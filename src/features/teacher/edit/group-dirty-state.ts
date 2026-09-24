/**
 * "Nhóm này có gì đổi so với lúc tải về không" — logic THUẦN, không React.
 *
 * ─── VÌ SAO TÁCH RA ─────────────────────────────────────────────────────────
 *
 * Đây là so sánh hai object: không cần React, không cần mạng, không cần DB. Tách ra
 * thì `verify:edit-dirty-state` chạy offline trong một giây, và nó là nơi duy nhất
 * biết luật "thế nào là đã sửa".
 *
 * ─── `''` VÀ `null` LÀ CÙNG MỘT THỨ ─────────────────────────────────────────
 *
 * `<textarea>` rỗng trả `''`; DB lưu `null`. Không chuẩn hoá thì GV bấm vào ô
 * transcript rồi bấm ra là nhóm đã "bẩn", nút Lưu sáng lên, và cảnh báo "chưa lưu"
 * chặn đường ra khỏi trang — trong khi không có gì đổi.
 *
 * Chuẩn hoá ở ĐÂY và dùng CHÍNH hàm này lúc gửi lên server, để hai bên không lệch.
 */
import type { EditableGroup, EditableQuestion } from './edit-types'

/** `''` → `null`. Chuỗi khác giữ nguyên, KHÔNG trim: khoảng trắng đầu dòng trong
 *  passage là có nghĩa. */
export const normalizeText = (v: string | null | undefined): string | null =>
  v === undefined || v === null || v === '' ? null : v

const TEXT_FIELDS = [
  'question_text',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'explanation',
] as const

/**
 * Số ô đoạn văn phải hiện trên màn hình.
 *
 * Lấy VỊ TRÍ đoạn cuối có nội dung, KHÔNG phải SỐ đoạn có nội dung. `['a', '', 'c']`
 * là hợp lệ — ô giữa để trống có chủ đích. Đếm số thì ra 2 → chỉ hiện 2 ô → đoạn 3
 * biến mất khỏi màn hình, và lần lưu sau cắt mảng còn 2 phần tử → MẤT đoạn 3.
 *
 * `opened` là số ô GV đã bấm "+" để mở thêm. Lấy `max` với số ô cần thiết thì cả hai
 * chiều đều đúng: mở thêm ô rồi gõ vào, hay tải về một đề đã có sẵn hai đoạn.
 */
export function visiblePassageSlots(
  passages: (string | null)[],
  opened = 0,
  max = 3,
): number {
  const lastFilled = passages.reduce((acc, p, i) => (normalizeText(p) !== null ? i : acc), -1)
  return Math.min(max, Math.max(lastFilled + 1, opened))
}

/** Câu, đã chuẩn hoá — hình dạng dùng để so sánh VÀ để gửi lên server. */
export function normalizeQuestion(q: EditableQuestion): EditableQuestion {
  const out = { ...q }
  for (const f of TEXT_FIELDS) out[f] = normalizeText(q[f])
  return out
}

/** Nhóm, đã chuẩn hoá. `passages` bỏ phần tử rỗng ở CUỐI — ô trống cuối mảng là
 *  chưa điền, không phải một đoạn văn rỗng. */
export function normalizeGroup(g: EditableGroup): EditableGroup {
  const passages = [...g.passages]
  while (passages.length > 0 && normalizeText(passages[passages.length - 1]) === null) {
    passages.pop()
  }
  return {
    ...g,
    passages,
    transcript: normalizeText(g.transcript),
    audio_url: normalizeText(g.audio_url),
    image_url: normalizeText(g.image_url),
    dictation_template: normalizeText(g.dictation_template),
    questions: g.questions.map(normalizeQuestion),
  }
}

function sameQuestion(a: EditableQuestion, b: EditableQuestion): boolean {
  if (a.correct_answer !== b.correct_answer) return false
  return TEXT_FIELDS.every((f) => a[f] === b[f])
}

/** Id các câu đã đổi nội dung. Rỗng ⟺ mọi câu còn nguyên. */
export function changedQuestionIds(original: EditableGroup, draft: EditableGroup): string[] {
  const before = new Map(normalizeGroup(original).questions.map((q) => [q.id, q]))
  return normalizeGroup(draft)
    .questions.filter((q) => {
      const prev = before.get(q.id)
      return prev === undefined || !sameQuestion(prev, q)
    })
    .map((q) => q.id)
}

/**
 * Có câu nào đổi `correct_answer` không.
 *
 * Dùng để hỏi GV TRƯỚC khi lưu: "đổi đáp án sẽ cần chấm lại N bài". Server cũng tự
 * đo lại và trả `answers_changed` — đây chỉ là để hiện cảnh báo sớm, không phải
 * nguồn sự thật.
 */
export function answerChanged(original: EditableGroup, draft: EditableGroup): boolean {
  const before = new Map(original.questions.map((q) => [q.id, q.correct_answer]))
  return draft.questions.some((q) => before.get(q.id) !== q.correct_answer)
}

/** Nhóm có gì đổi không — media, passage, transcript, hay bất kỳ câu nào. */
export function isGroupDirty(original: EditableGroup, draft: EditableGroup): boolean {
  const a = normalizeGroup(original)
  const b = normalizeGroup(draft)

  if (a.audio_url !== b.audio_url) return true
  if (a.audio_duration_seconds !== b.audio_duration_seconds) return true
  if (a.image_url !== b.image_url) return true
  if (a.transcript !== b.transcript) return true
  if (a.dictation_template !== b.dictation_template) return true
  if (a.passages.length !== b.passages.length) return true
  if (a.passages.some((p, i) => normalizeText(p) !== normalizeText(b.passages[i]))) return true

  return changedQuestionIds(original, draft).length > 0
}
