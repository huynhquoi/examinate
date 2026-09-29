/**
 * Ngữ cảnh `Outlet` của layout `/dictation/:examId` (`routes/dictation-exam.tsx`,
 * phase 02 — route lồng nhau). Ba route con — `dictation-exam-groups.tsx` (index),
 * `dictation-group-doing.tsx` (`:groupId`), `dictation-group-result.tsx`
 * (`:groupId/result`) — đọc `examId`/`examTitle`/`groups`/`identityToken` qua đây
 * thay vì tự gọi lại `practiceExamDetail`/`dictationStart`: layout đã tải MỘT LẦN,
 * đổi đoạn chỉ đổi route con, KHÔNG tải lại đề (Architecture, phase-02.md).
 *
 * `identityToken` ở đây LUÔN khác `null` — layout chỉ render `<Outlet/>` sau khi
 * `useDictationExam` đã ở trạng thái `ready` (token đã được dùng để tải thành công).
 */
import { useOutletContext } from 'react-router-dom'
import type { DictationGroup } from './dictation-types'

export type DictationExamOutletContext = {
  examId: string
  examTitle: string
  groups: DictationGroup[]
  identityToken: string
  /**
   * `<audio onError>`/`<img onError>` của đoạn đang làm gọi lại để lấy signed URL
   * mới — xem `use-dictation-audio-refresh.ts`. Nhận `examId` (dù layout chỉ có một
   * đề) để giữ đúng chữ ký hàm gốc, tránh phải đổi luôn cả `use-dictation-exam.ts`.
   */
  refreshAudioUrls: (examId: string) => void
}

export function useDictationExamOutlet(): DictationExamOutletContext {
  return useOutletContext<DictationExamOutletContext>()
}
