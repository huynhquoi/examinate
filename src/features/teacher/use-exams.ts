import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { ExamEditPayload } from './edit/edit-types'

export type TeacherExam = {
  id: string
  title: string
  is_disabled: boolean
  created_at: string
  tags: { id: string; name: string }[]
}

type RawExamRow = {
  id: string
  title: string
  is_disabled: boolean
  created_at: string
  exam_tags: { tags: { id: string; name: string } | null }[] | null
}

export const EXAMS_KEY = ['teacher', 'exams'] as const

export function useExams() {
  return useQuery({
    queryKey: EXAMS_KEY,
    queryFn: async (): Promise<TeacherExam[]> => {
      const { data, error } = await supabase
        .from('exams')
        .select('id, title, is_disabled, created_at, exam_tags(tags(id,name))')
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      // Cast via unknown: supabase-js types nested embeds as arrays but to-one FKs return an object.
      return ((data ?? []) as unknown as RawExamRow[]).map((row) => ({
        id: row.id,
        title: row.title,
        is_disabled: row.is_disabled,
        created_at: row.created_at,
        tags: (row.exam_tags ?? [])
          .map((et) => et.tags)
          .filter((tag): tag is { id: string; name: string } => tag !== null),
      }))
    },
  })
}

export function useSetExamDisabled() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { examId: string; disabled: boolean }): Promise<void> => {
      const { error } = await supabase
        .from('exams')
        .update({ is_disabled: input.disabled })
        .eq('id', input.examId)
      if (error) throw new Error(error.message)
    },
    onSuccess: (_data, input) => {
      // The edit page never refetches, so its cached flag must be updated here or the toggle stays stale.
      qc.setQueryData<ExamEditPayload>(['exam-edit', input.examId], (old) =>
        old ? { ...old, exam: { ...old.exam, is_disabled: input.disabled } } : old,
      )
      return qc.invalidateQueries({ queryKey: EXAMS_KEY })
    },
  })
}
