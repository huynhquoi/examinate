/**
 * Bug 2 (phase-04.md KI8): làm mới signed URL audio/ảnh khi hết hạn (TTL 3 giờ,
 * tab để mở lâu — [Red Team #14]), TÁCH KHỎI `use-dictation-exam.ts` để file đó
 * không vượt 200 dòng.
 *
 * Phase 02 (route lồng nhau): nhận `setGroups` thay vì `setScreen` — layout
 * `dictation-exam.tsx` giờ chỉ giữ MỘT mảng `groups` PHẲNG (không còn máy trạng thái
 * `groups ↔ doing ↔ result` gộp chung một `Screen` như hook trạng thái cũ của
 * `/dictation` (đã xoá, phase 02) từng làm, nên làm mới xong chỉ cần THAY NGUYÊN
 * mảng — route con
 * (`dictation-group-doing.tsx`) tự suy lại `group` theo `groupId` từ `groups` mới,
 * hàm này không cần biết đang ở màn nào.
 *
 * `refreshedExamsRef` giữ tập `examId` đã làm mới trong phiên — MỖI ĐỀ làm mới
 * TỐI ĐA MỘT LẦN. Bản trước gọi lại `dictationStart` MỖI LẦN `<audio onError>`
 * bắn (file audio hỏng/thiếu VĨNH VIỄN → nhận URL mới xong vẫn cùng file hỏng đó →
 * lỗi lại ngay → vòng lặp request vô hạn). Lần lỗi tiếp theo trong cùng phiên im
 * lặng — `DictationPlayer` đã tự hiện "Không phát được audio"/"chưa có file nghe"
 * khi path là `null`, không cần lỗi thứ hai để biết điều đó.
 */
import { useCallback, useRef } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { dictationStart } from './dictation-api'
import type { DictationGroup } from './dictation-types'

export function useDictationAudioRefresh(
  identityToken: string | null,
  setGroups: Dispatch<SetStateAction<DictationGroup[]>>,
) {
  const refreshedExamsRef = useRef<Set<string>>(new Set())

  return useCallback(
    (examId: string) => {
      if (identityToken === null) return
      if (refreshedExamsRef.current.has(examId)) return
      refreshedExamsRef.current.add(examId)

      dictationStart(identityToken, examId)
        .then((freshGroups) => {
          setGroups(freshGroups)
        })
        .catch(() => {
          // Không cứu được lần này — im lặng, xem doc-comment trên.
        })
    },
    [identityToken, setGroups],
  )
}
