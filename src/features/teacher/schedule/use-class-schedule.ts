import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'
import type { ClassSchedule, ScheduleSlot } from './schedule-month'

const ERRORS: Record<string, string> = {
  invalid_schedule: 'Lịch chưa đúng. Kiểm tra lại ngày bắt đầu, số buổi, thứ và giờ học.',
  schedule_started: 'Khoá đã có buổi học qua nên không đổi được ngày bắt đầu.',
  before_class_start: 'Có buổi nằm trước ngày bắt đầu khoá. Chọn ngày học muộn hơn hoặc ngày bắt đầu sớm hơn.',
  planned_below_held: 'Số buổi ít hơn số buổi đã qua, đã dời và đã thêm. Nhập số lớn hơn.',
  class_ended: 'Lớp đã kết thúc nên không đổi được lịch.',
  schedule_has_attendance: 'Lịch đã có buổi điểm danh nên không xoá được.',
  no_schedule: 'Lớp chưa có lịch học. Tải lại trang rồi thử lại.',
  too_many_sessions: 'Lớp đã đủ 200 buổi, không thêm được nữa.',
  invalid_session: 'Ngày, giờ hoặc thời lượng chưa đúng.',
  session_unchanged: 'Ngày, giờ và thời lượng chưa thay đổi.',
  session_time_taken: 'Lớp đã có một buổi vào đúng giờ này.',
  session_cancelled: 'Buổi này đã huỷ. Tải lại trang để xem lịch mới.',
  session_marked: 'Buổi này đã điểm danh nên không dời hay huỷ được.',
  invalid_reason: 'Chọn một lý do.',
  note_required: 'Chọn "Khác" thì cần ghi rõ lý do.',
  note_too_long: 'Ghi chú tối đa 300 ký tự.',
}

type RpcError = { code: string; message: string }

const toError = ({ code, message }: RpcError) =>
  new Error(code === '42501' ? 'Lớp không tồn tại hoặc không phải lớp của bạn.' : (ERRORS[message] ?? message))

export type ScheduleInput = { startsOn: string; planned: number; slots: ScheduleSlot[] }

const scheduleArgs = (classId: string, { startsOn, planned, slots }: ScheduleInput) => ({
  p_class_id: classId,
  p_starts_on: startsOn,
  p_planned: planned,
  p_slots: slots,
})

export function useClassSchedule(classId: string) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'class-schedule', classId],
    // Sessions turn into past ones as time goes by, so an old copy is never good enough.
    refetchOnMount: 'always',
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('class_schedule', { p_class_id: classId })
      if (error) throw toError(error)
      return data as ClassSchedule
    },
  })
}

export function useSchedulePreview(classId: string, input: ScheduleInput | null) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'class-schedule-preview', classId, input],
    enabled: input !== null,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (input === null) throw new Error('missing schedule input')
      const { data, error } = await supabase.rpc('class_schedule_preview', scheduleArgs(classId, input))
      if (error) throw toError(error)
      return data as { planned: number; ends_on: string }
    },
  })
}

type Change = { reason: string; note: string }
type When = { date: string; time: string; duration: number }

export type ScheduleAction =
  | { type: 'set'; classId: string; input: ScheduleInput }
  | { type: 'clear'; classId: string }
  | ({ type: 'add'; classId: string; note: string } & When)
  | ({ type: 'move'; sessionId: string } & When & Change)
  | ({ type: 'cancel'; sessionId: string } & Change)

function send(action: ScheduleAction) {
  switch (action.type) {
    case 'set':
      return supabase.rpc('class_schedule_set', scheduleArgs(action.classId, action.input))
    case 'clear':
      return supabase.rpc('class_schedule_clear', { p_class_id: action.classId })
    case 'add':
      return supabase.rpc('class_session_add', {
        p_class_id: action.classId, p_date: action.date, p_time: action.time, p_duration: action.duration, p_note: action.note,
      })
    case 'move':
      return supabase.rpc('class_session_move', {
        p_session_id: action.sessionId, p_date: action.date, p_time: action.time, p_duration: action.duration,
        p_reason: action.reason, p_note: action.note,
      })
    case 'cancel':
      return supabase.rpc('class_session_cancel', { p_session_id: action.sessionId, p_reason: action.reason, p_note: action.note })
  }
}

export function useScheduleAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (action: ScheduleAction) => {
      const { error } = await send(action)
      // A session replaced by a schedule edit fails the same way as a class that is not yours.
      if (error?.code === '42501' && 'sessionId' in action)
        throw new Error('Không tìm thấy buổi học này. Lịch có thể vừa được sửa, hãy đóng hộp thoại rồi mở lại buổi học.')
      if (error) throw toError(error)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}
