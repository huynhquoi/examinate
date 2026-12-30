import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'

const ERRORS: Record<string, string> = {
  '42501': 'Lớp không tồn tại hoặc không phải lớp của bạn.',
  '22023': 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.',
}

type Input = { id: string; startsOn: string | null; endsOn: string | null }

export function useSetClassDates() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, startsOn, endsOn }: Input) => {
      const { error } = await supabase.rpc('class_set_dates', { p_class_id: id, p_starts_on: startsOn, p_ends_on: endsOn })
      if (error) throw new Error(ERRORS[error.code] ?? error.message)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}
