import { useOutletContext } from 'react-router-dom'
import type { DictationGroup } from './dictation-types'

export type DictationExamOutletContext = {
  examId: string
  examTitle: string
  groups: DictationGroup[]
  identityToken: string
  refreshAudioUrls: (examId: string) => void
}

export function useDictationExamOutlet(): DictationExamOutletContext {
  return useOutletContext<DictationExamOutletContext>()
}
