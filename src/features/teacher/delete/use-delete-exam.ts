/**
 * Mutation xoá đề. Server (`delete-exam`) chặn nếu đề còn lượt thi/luyện tập, trả
 * lỗi qua `EdgeFunctionError` — UI đọc `error.message` để hiện lý do bằng tiếng Việt.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deleteExam } from './delete-api'

export function useDeleteExam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { examId: string }) => deleteExam(input.examId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher', 'exams'] }),
  })
}
