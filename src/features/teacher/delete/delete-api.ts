import { supabase } from '@/lib/supabase-client'
import { unwrapFunctionResponse as unwrap } from '../unwrap-function-response'
import { withFunctionRegion } from '@/lib/edge-function-region'

export type DeleteExamResult = {
  ok: true
  deletedGroups: number
  deletedQuestions: number
  mediaLeft: number
}

export function deleteExam(examId: string): Promise<DeleteExamResult> {
  return unwrap<DeleteExamResult>(
    supabase.functions.invoke(withFunctionRegion('delete-exam'), { body: { examId } }),
  )
}
