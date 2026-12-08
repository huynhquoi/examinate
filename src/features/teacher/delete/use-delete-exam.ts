import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deleteExam } from './delete-api'

export function useDeleteExam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { examId: string }) => deleteExam(input.examId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher', 'exams'] }),
  })
}
