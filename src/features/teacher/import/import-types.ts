/**
 * Hình dạng dữ liệu của luồng nhập đề qua web.
 *
 * Khai lại độc lập với `scripts/lib/exam-import/exam-import-types.ts` — cùng lý do như
 * `exam-types.ts`: file đó được Edge Function (Deno) và CLI (Node) dùng, còn đây là
 * bundle browser. Hợp đồng giữa hai bên do `verify:import-exam-web` cưỡng chế, chạy
 * trên đường dây thật.
 */

/** Một hàng sheet `Groups`, kèm số dòng Excel gốc để báo lỗi sửa được. */
export type ParsedGroup = {
  excelRow: number
  groupKey: string
  part: number | null
  order: number | null
  audioFile: string | null
  imageFile: string | null
  passageCells: (string | null)[]
  transcript: string | null
}

/** Một hàng sheet `Questions`. */
export type ParsedQuestion = {
  excelRow: number
  groupKey: string
  questionNo: number | null
  questionText: string | null
  optA: string | null
  optB: string | null
  optC: string | null
  optD: string | null
  answer: string | null
  answerCheck: string | null
  explanation: string | null
}

export type ValidationIssue = {
  sheet: 'Groups' | 'Questions' | '(tổng thể)'
  /** `null` khi lỗi ở mức toàn bộ đề (ví dụ thiếu cả một part). */
  row: number | null
  message: string
}

export type PartSummary = {
  part: number
  groups: number
  questions: number
  audioFiles: number
}

export type ImportSummary = {
  totalGroups: number
  totalQuestions: number
  parts: PartSummary[]
}

export type ImportReadResult = {
  /** `true` = không lỗi nào VÀ không thiếu media → nhập được. */
  ok: boolean
  summary: ImportSummary
  /** Mọi tên file media mà đề tham chiếu. */
  mediaFiles: string[]
  /** File được tham chiếu mà GV chưa chọn. */
  missingMedia: string[]
  issueCount: number
  issues: ValidationIssue[]
  /** Bản text để copy nguyên khối đi sửa. */
  issuesText: string
  groups?: ParsedGroup[]
  questions?: ParsedQuestion[]
}
