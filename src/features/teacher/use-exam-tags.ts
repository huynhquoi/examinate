import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { EXAMS_KEY } from './use-exams'

export type Tag = { id: string; name: string }

const TAGS_KEY = ['teacher', 'tags'] as const
const examTagsKey = (examId: string) => ['teacher', 'exam-tags', examId] as const

export function useTags() {
  return useQuery({
    queryKey: TAGS_KEY,
    queryFn: async (): Promise<Tag[]> => {
      const { data, error } = await supabase.from('tags').select('id, name').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Tag[]
    },
  })
}

export function useCreateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (name: string): Promise<Tag> => {
      const trimmed = name.trim()
      const { data, error } = await supabase
        .from('tags')
        .insert({ name: trimmed })
        .select('id, name')
        .single()

      if (!error) return data as Tag

      if (error.code !== '23505') throw new Error(error.message)

      const { data: all, error: listError } = await supabase.from('tags').select('id, name')
      if (listError) throw new Error(listError.message)
      const existing = (all as Tag[] | null)?.find(
        (t) => t.name.toLowerCase() === trimmed.toLowerCase(),
      )
      if (!existing) throw new Error('Tag đã tồn tại nhưng không đọc lại được. Thử lại.')
      return existing
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: TAGS_KEY }),
  })
}

export function useExamTags(examId: string) {
  return useQuery({
    queryKey: examTagsKey(examId),
    queryFn: async (): Promise<Tag[]> => {
      const { data, error } = await supabase
        .from('exam_tags')
        .select('tags(id, name)')
        .eq('exam_id', examId)
      if (error) throw new Error(error.message)
      // Cast via unknown: supabase-js types nested embeds as arrays but to-one FKs return an object.
      return ((data ?? []) as unknown as { tags: Tag | null }[])
        .map((row) => row.tags)
        .filter((tag): tag is Tag => tag !== null)
    },
  })
}

export function useAddExamTag(examId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (tagId: string): Promise<void> => {
      const { error } = await supabase.from('exam_tags').insert({ exam_id: examId, tag_id: tagId })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: examTagsKey(examId) })
      void qc.invalidateQueries({ queryKey: EXAMS_KEY })
    },
  })
}

export function useRemoveExamTag(examId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (tagId: string): Promise<void> => {
      const { error } = await supabase
        .from('exam_tags')
        .delete()
        .eq('exam_id', examId)
        .eq('tag_id', tagId)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: examTagsKey(examId) })
      void qc.invalidateQueries({ queryKey: EXAMS_KEY })
    },
  })
}
