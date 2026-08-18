/**
 * Thay một file media của group: đo → xin URL → tải lên → trả path MỚI.
 *
 * Tách khỏi panel vì đây là một chuỗi bốn bước có thể hỏng ở từng bước, còn panel
 * chỉ nên lo phần hiển thị. Và tách ra thì `audio` với `image` dùng chung một đường,
 * khác nhau đúng chỗ có đo độ dài hay không.
 *
 * KHÔNG ghi DB — chỉ trả `{ path, durationSeconds }` để caller đưa vào bản nháp. Ghi
 * xảy ra lúc GV bấm Lưu, và server mới là nơi xoá file cũ (xem `edit-api.ts`).
 */
import { useCallback, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { measureAudioSeconds } from '../import/measure-audio'
import { requestMediaUpload, uploadMediaFile } from './edit-api'

export type ReplacedMedia = { path: string; durationSeconds: number | null }

export function useMediaReplace(examId: string) {
  const guard = useSubmitGuard()
  const [error, setError] = useState<string | null>(null)

  const replace = useCallback(
    async (file: File, kind: 'audio' | 'image'): Promise<ReplacedMedia | null> => {
      let result: ReplacedMedia | null = null
      setError(null)
      await guard.run(async () => {
        try {
          // Đo TRƯỚC khi tải lên: file audio hỏng metadata thì dừng ngay, không để lại
          // một file mồ côi trong bucket.
          const durationSeconds = kind === 'audio' ? await measureAudioSeconds(file) : null

          const [up] = await requestMediaUpload(examId, [file.name])
          if (!up) throw new Error('Server không cấp được đường tải lên.')
          await uploadMediaFile(up, file)

          result = { path: up.path, durationSeconds }
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        }
      })
      return result
    },
    [examId, guard],
  )

  return { replace, busy: guard.pending, error, clearError: () => setError(null) }
}
