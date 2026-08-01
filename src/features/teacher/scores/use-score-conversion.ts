/**
 * Đọc / sửa bảng quy đổi điểm qua Edge Function `score-conversion`.
 *
 * Bảng `score_conversion` deny-all với `authenticated` (xem migration RLS), nên
 * không có đường nào từ client ngoài function này.
 *
 * Dùng TanStack Query được vì trang này nằm trong subtree `/teacher` — nguồn sự thật
 * là server, đúng phạm trù Query sinh ra để quản lý. (Khác hẳn đường đáp án lúc thi:
 * CLAUDE.md §7.)
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { ScoreRow } from '@/lib/validate-score-conversion'
import { unwrapFunctionResponse } from '../unwrap-function-response'

export type ScoreReadResult = { rows: ScoreRow[]; issues: string[] }
export type ScoreSaveResult = { ok: true; saved: number; regraded: number }

const KEY = ['teacher', 'score-conversion'] as const

export function useScoreConversion() {
  return useQuery({
    queryKey: KEY,
    queryFn: () =>
      unwrapFunctionResponse<ScoreReadResult>(
        supabase.functions.invoke('score-conversion?action=read', { method: 'POST' }),
      ),
  })
}

export function useSaveScoreConversion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (rows: ScoreRow[]) =>
      unwrapFunctionResponse<ScoreSaveResult>(
        supabase.functions.invoke('score-conversion?action=save', { body: { rows } }),
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: KEY })
      /**
       * Điểm vừa được chấm lại → bảng điểm mọi đề đang nằm trong cache đều cũ.
       *
       * Key là TIỀN TỐ `['teacher','attempts']`, không kèm `examId`: TanStack khớp
       * theo tiền tố nên một lời gọi phủ hết mọi đề. Và phải là key CÓ THẬT — key
       * gõ nhầm không báo lỗi, nó chỉ lặng lẽ không invalidate gì (bài học 59).
       */
      await qc.invalidateQueries({ queryKey: ['teacher', 'attempts'] })
    },
  })
}
