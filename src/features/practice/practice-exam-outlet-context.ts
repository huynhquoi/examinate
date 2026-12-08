import { useOutletContext } from 'react-router-dom'
import type { PracticeExamCard } from './practice-types'

export type PracticeExamOutletContext = {
  exam: PracticeExamCard
  identityToken: string
}

export function usePracticeExamOutlet(): PracticeExamOutletContext {
  return useOutletContext<PracticeExamOutletContext>()
}
