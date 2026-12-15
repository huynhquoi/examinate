import { useCallback, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { measureAudioSeconds } from '../import/measure-audio'
import { assertMediaSize } from '../import/signed-upload'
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
          assertMediaSize(file)
          // Measure before uploading so a bad audio file never leaves an orphan in the bucket.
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
