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
      // Refresh signed URLs at most once per exam to avoid a refetch loop when audio keeps failing.
      if (refreshedExamsRef.current.has(examId)) return
      refreshedExamsRef.current.add(examId)

      dictationStart(identityToken, examId)
        .then((freshGroups) => {
          setGroups(freshGroups)
        })
        // Best-effort refresh: on failure keep the current groups and let the audio error UI show.
        .catch(() => {
        })
    },
    [identityToken, setGroups],
  )
}
