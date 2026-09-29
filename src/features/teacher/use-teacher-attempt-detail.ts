/**
 * Chi tiết MỘT lượt (luyện tập/dictation) của học sinh, cho GV — gọi Edge Function
 * `teacher-attempt-detail` (service_role phía server; gate là quyền sở hữu HỌC
 * SINH, CLAUDE.md §8 mục 3). Payload trả về Y HỆT payload học sinh nhận
 * (`PracticeResult` / `DictationAttemptDetail`) — tái dùng thẳng `PracticeResultView`/
 * `DictationResultView` mà không sửa gì ở hai component đó (phase 05).
 *
 * `supabase.functions.invoke` (không `fetch` thuần) để tự gắn `Authorization` từ
 * session GV — cùng lý do `delete-api.ts`/`edit-api.ts`.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { unwrapFunctionResponse as unwrap } from './unwrap-function-response'
import type { PracticeResult } from '@/features/practice/practice-types'
import type { DictationAttemptDetail } from '@/features/dictation/dictation-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

function invoke<T>(kind: 'practice' | 'dictation', attemptId: string): Promise<T> {
  return unwrap<T>(
    supabase.functions.invoke(withFunctionRegion('teacher-attempt-detail'), { body: { kind, attemptId } }),
  )
}

export function useTeacherPracticeAttemptDetail(attemptId: string | undefined) {
  return useQuery({
    queryKey: ['teacher', 'attempt-detail', 'practice', attemptId ?? ''],
    enabled: attemptId !== undefined,
    queryFn: () => invoke<PracticeResult>('practice', attemptId as string),
  })
}

export function useTeacherDictationAttemptDetail(attemptId: string | undefined) {
  return useQuery({
    queryKey: ['teacher', 'attempt-detail', 'dictation', attemptId ?? ''],
    enabled: attemptId !== undefined,
    queryFn: () => invoke<DictationAttemptDetail>('dictation', attemptId as string),
  })
}
