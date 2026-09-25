/**
 * Hình dạng payload của `dictation-start`/`dictation-submit`/`dictation-history`
 * (phase 02, 04 — luyện nghe điền từ). FILE LÁ — không import gì.
 *
 * Khai lại ĐỘC LẬP với `_shared/**` của Edge Function — những file đó là Deno và
 * import `npm:@supabase/supabase-js@2`, kéo vào bundle Vite là vỡ (cùng lý do
 * `practice-types.ts`/`exam-types.ts`). Hợp đồng được cưỡng chế bằng
 * `verify:dictation-fn`/`verify:dictation-submit` chạy trên đường dây thật, không
 * bằng type dùng chung.
 *
 * KHÔNG tái dùng `PracticeGroup` (`practice-types.ts`) — group ở đây không có
 * `questions`, không có `passages`, có `markedText`: shape khác hẳn, ép chung là
 * type nói dối.
 */
export type DictationGroup = {
  id: string
  part: number
  orderIndex: number
  /**
   * Văn bản đã đánh dấu `[từ]` — SERVER là nguồn DUY NHẤT của bộ ô (phase 04, KI2).
   * Client CHỈ `parseMarkedText`, KHÔNG tự đục lại (`buildCloze` không còn dùng ở
   * đây — bộ ô giờ CỐ ĐỊNH theo group, không phải random mỗi lần mở).
   * Ô ĐÃ CHE (`[]`) — đáp án chỉ có trong `DictationResult.markedText` sau khi nộp.
   */
  markedText: string
  blankSource: 'teacher' | 'auto'
  /** `null` khi group không có ảnh (Part 2/3/4 phần lớn) hoặc chưa upload. */
  imagePath: string | null
  /** `null` khi file audio chưa upload trong bucket — transcript vẫn luyện được. */
  audioPath: string | null
  audioDurationSeconds: number | null
}

/** Kết quả MỘT lượt luyện nghe điền từ — hình dạng CHUNG của response
 *  `dictation-submit` VÀ `dictation-history?action=detail` (trừ hai trường thêm
 *  ở detail, xem `DictationAttemptDetail`). */
export type DictationResult = {
  attemptId: string
  markedText: string
  answers: string[]
  correct: boolean[]
  correctCount: number
  blanksTotal: number
  durationSeconds: number
  submittedAt: string
}

/** Một dòng trong `dictation-history?action=list`. */
export type DictationAttemptRow = {
  id: string
  examId: string
  examTitle: string
  part: number
  orderIndex: number
  correctCount: number
  blanksTotal: number
  durationSeconds: number
  submittedAt: string
}

export type DictationHistoryList = {
  attempts: DictationAttemptRow[]
  page: number
  pageSize: number
  total: number
}

/** `dictation-history?action=detail` — thêm `examTitle` + `audioPath` (nghe lại,
 *  ký mới) so với `DictationResult` gốc. */
export type DictationAttemptDetail = DictationResult & {
  examTitle: string
  audioPath: string | null
}
