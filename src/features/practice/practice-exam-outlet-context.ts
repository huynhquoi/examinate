import { useOutletContext } from 'react-router-dom'
import type { PracticeExamDetailData } from './practice-exam-api'

export type PracticeExamOutletContext = {
  exam: PracticeExamDetailData
  identityToken: string
}

export function usePracticeExamOutlet(): PracticeExamOutletContext {
  return useOutletContext<PracticeExamOutletContext>()
}
