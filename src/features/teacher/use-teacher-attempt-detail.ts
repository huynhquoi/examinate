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
