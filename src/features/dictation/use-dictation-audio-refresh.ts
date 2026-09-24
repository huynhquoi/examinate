/**
 * Bug 2 (phase-04.md KI8): làm mới signed URL audio/ảnh khi hết hạn (TTL 3 giờ,
 * tab để mở lâu — [Red Team #14]), TÁCH KHỎI `use-dictation-flow.ts` để file đó
 * không vượt 200 dòng.
 *
 * `refreshedExamsRef` giữ tập `examId` đã làm mới trong phiên — MỖI ĐỀ làm mới
 * TỐI ĐA MỘT LẦN. Bản trước gọi lại `dictationStart` MỖI LẦN `<audio onError>`
 * bắn (file audio hỏng/thiếu VĨNH VIỄN → nhận URL mới xong vẫn cùng file hỏng đó →
 * lỗi lại ngay → vòng lặp request vô hạn). Lần lỗi tiếp theo trong cùng phiên im
 * lặng — `DictationPlayer` đã tự hiện "Không phát được audio" khi `audioPath` là
 * `null`, không cần lỗi thứ hai để biết điều đó.
 */
import { useCallback, useRef } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { dictationStart } from './dictation-api'
import type { Screen } from './use-dictation-flow'

export function useDictationAudioRefresh(
  identityToken: string | null,
  setScreen: Dispatch<SetStateAction<Screen>>,
) {
  const refreshedExamsRef = useRef<Set<string>>(new Set())

  return useCallback(
    (examId: string) => {
      if (identityToken === null) return
      if (refreshedExamsRef.current.has(examId)) return
      refreshedExamsRef.current.add(examId)

      dictationStart(identityToken, examId)
        .then((freshGroups) => {
          setScreen((prev) => {
            if (prev.kind === 'groups' && prev.examId === examId) {
              return { ...prev, groups: freshGroups }
            }
            if ((prev.kind === 'doing' || prev.kind === 'result') && prev.examId === examId) {
              const freshGroup = freshGroups.find((g) => g.id === prev.group.id) ?? prev.group
              return { ...prev, groups: freshGroups, group: freshGroup }
            }
            return prev
          })
        })
        .catch(() => {
          // Không cứu được lần này — im lặng, xem doc-comment trên.
        })
    },
    [identityToken, setScreen],
  )
}
