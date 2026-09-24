/**
 * Tag toàn cục (`tags`) + gán tag cho MỘT đề (`exam_tags`) — phase 02.
 *
 * Không cần Edge Function: RLS cho `authenticated` select/insert `tags`, và
 * select/insert/delete `exam_tags` cho đề CỦA CHÍNH GV đó (CLAUDE.md §4, migration
 * `exam_tags_and_hub_page`) — cùng lý do `use-exams.ts` không cần Edge Function.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { EXAMS_KEY } from './use-exams'

export type Tag = { id: string; name: string }

const TAGS_KEY = ['teacher', 'tags'] as const
const examTagsKey = (examId: string) => ['teacher', 'exam-tags', examId] as const

/** Toàn bộ tag hệ thống, cho combobox — vài chục hàng, không phân trang. */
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

/**
 * Tạo tag mới. Trùng tên KHÔNG PHÂN BIỆT hoa/thường (DB unique index
 * `tags_name_ci_uniq` trên `lower(name)`) → 23505 → refetch danh sách tag rồi TRẢ
 * VỀ tag đã có, KHÔNG báo lỗi (CLAUDE.md §4, phase 02 Key Insight #6: gõ "toeic" khi
 * đã có "TOEIC" là gán tag có sẵn, không tạo trùng).
 *
 * So khớp tên bằng JS (không phải `ilike` trên chuỗi người dùng gõ) — tránh `%`/`_`
 * trong tên tag bị hiểu nhầm thành wildcard (cùng cẩn trọng với `practice_hub_page`).
 */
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

/** Tag ĐANG gán cho một đề — nguồn cho chip trong `exam-tag-editor.tsx`. */
export function useExamTags(examId: string) {
  return useQuery({
    queryKey: examTagsKey(examId),
    queryFn: async (): Promise<Tag[]> => {
      const { data, error } = await supabase
        .from('exam_tags')
        .select('tags(id, name)')
        .eq('exam_id', examId)
      if (error) throw new Error(error.message)
      // `as unknown as` — cùng lý do `use-exams.ts`: kiểu supabase-js suy ra cho embed
      // không khớp hình dạng thật lúc runtime (to-one FK trả object, không phải mảng).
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
