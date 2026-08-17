/**
 * Đường dây tới Edge Function `delete-exam`.
 *
 * Dùng `supabase.functions.invoke` (không `fetch` thuần) để tự gắn `Authorization`
 * từ session GV — cùng lý do như `edit-api.ts`/`import-api.ts`.
 */
import { supabase } from '@/lib/supabase-client'
import { unwrapFunctionResponse as unwrap } from '../unwrap-function-response'

export type DeleteExamResult = {
  ok: true
  deletedGroups: number
  deletedQuestions: number
  deletedLinks: number
}

export function deleteExam(examId: string): Promise<DeleteExamResult> {
  return unwrap<DeleteExamResult>(supabase.functions.invoke('delete-exam', { body: { examId } }))
}
