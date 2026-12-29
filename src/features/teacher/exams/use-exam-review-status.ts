import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { EXAMS_KEY } from '../use-exams'

export type ExamReviewStatus = { missingExplanations: number; missingTranscripts: number }

type Row = { exam_id: string; missing_explanations: number; missing_transcripts: number }

// Only exams with something missing are in the map.
export function useExamReviewStatus() {
  return useQuery({
    queryKey: [...EXAMS_KEY, 'review'],
    // Editing an exam's text changes this without touching the exam list.
    staleTime: 0,
    queryFn: async (): Promise<ReadonlyMap<string, ExamReviewStatus>> => {
      const { data, error } = await supabase.rpc('admin_exam_review_status')
      if (error) throw new Error(error.message)
      return new Map(
        ((data ?? []) as Row[]).map((row) => [
          row.exam_id,
          { missingExplanations: row.missing_explanations, missingTranscripts: row.missing_transcripts },
        ]),
      )
    },
  })
}

export function reviewNote({ missingExplanations, missingTranscripts }: ExamReviewStatus): string {
  const parts = []
  if (missingExplanations > 0) parts.push(`${missingExplanations} giải thích`)
  if (missingTranscripts > 0) parts.push(`${missingTranscripts} transcript`)
  return `Thiếu ${parts.join(', ')}`
}
