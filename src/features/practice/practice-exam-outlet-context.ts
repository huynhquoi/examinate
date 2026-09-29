/**
 * Outlet context của layout `/practice/:examId` (phase 01) — đề + token định danh đã
 * tải xong, giao cho 4 route con (`index`/`setup`/`do`/`result`) qua
 * `<Outlet context={...}/>` của `routes/practice-exam.tsx`. Thay cho việc truyền
 * props xuống `PracticeExamPageReady` như bản trước phase 01 — route con giờ tự đọc
 * qua hook này, không cần cha truyền tay.
 */
import { useOutletContext } from 'react-router-dom'
import type { PracticeExamCard } from './practice-types'

export type PracticeExamOutletContext = {
  exam: PracticeExamCard
  identityToken: string
}

export function usePracticeExamOutlet(): PracticeExamOutletContext {
  return useOutletContext<PracticeExamOutletContext>()
}
