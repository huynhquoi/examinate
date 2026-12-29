import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { EXAMS_KEY } from '../use-exams'

export function useSetExamsDisabled() {
  const qc = useQueryClient()
  return useMutation({
    // One statement for the whole list: a dropped connection changes every exam or none.
    mutationFn: async (input: { examIds: string[]; disabled: boolean }): Promise<void> => {
      const { data, error } = await supabase
        .from('exams')
        .update({ is_disabled: input.disabled })
        .in('id', input.examIds)
        .select('id')
      if (error) throw new Error(error.message)
      if (data.length !== input.examIds.length) {
        throw new Error(`Chỉ đổi được ${data.length}/${input.examIds.length} đề: có đề đã bị xoá. Xem lại danh sách.`)
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: EXAMS_KEY }),
  })
}

export function useTagExams() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { examIds: string[]; tagId: string }): Promise<void> => {
      const { error } = await supabase.from('exam_tags').upsert(
        input.examIds.map((exam_id) => ({ exam_id, tag_id: input.tagId })),
        { onConflict: 'exam_id,tag_id', ignoreDuplicates: true },
      )
      if (error) throw new Error(error.message)
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['teacher', 'exam-tags'] })
      void qc.invalidateQueries({ queryKey: EXAMS_KEY })
    },
  })
}
