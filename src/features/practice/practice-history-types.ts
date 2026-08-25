/**
 * Type thuần cho lịch sử luyện tập — KHÔNG import runtime nào.
 *
 * Tách khỏi `use-practice-stats.ts` (import `@tanstack/react-query`) để cả bên GV lẫn
 * bên học sinh đều import được `PracticeAttemptRow` mà không kéo TanStack Query vào
 * bundle học sinh. `scripts/verify-student-bundle.ts` đi đồ thị import TĨNH và khớp cả
 * `import type` — file thuần type này là nơi trung lập cho cả hai phía (CLAUDE.md §7).
 */
export type PracticeAttemptRow = {
  attempt_id: string
  exam_id: string
  exam_title: string
  scope: 'full' | 'part'
  /** 1 hoặc nhiều part, đã sắp tăng. `null` khi scope='full'. */
  parts: number[] | null
  started_at: string
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  total_score: number | null
}
