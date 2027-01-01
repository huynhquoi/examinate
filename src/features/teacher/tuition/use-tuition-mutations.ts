import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { PostgrestError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase-client'
import { TUITION_KEY, type EntryKind, type PayMethod } from './use-class-tuition'

const ERRORS: Record<string, string> = {
  fee_invalid: 'Học phí phải là số nguyên từ 0 đến 1.000.000.000 đ.',
  amount_invalid: 'Số tiền không hợp lệ, tối đa 1.000.000.000 đ.',
  reason_required: 'Cần ghi lý do.',
  reason_too_long: 'Lý do dài quá 300 ký tự.',
  kind_invalid: 'Loại khoản tiền không hợp lệ.',
  method_invalid: 'Chọn tiền mặt hoặc chuyển khoản.',
  date_invalid: 'Ngày phải từ 01/01/2020 đến hôm nay.',
  note_too_long: 'Ghi chú dài quá 300 ký tự.',
  student_not_in_class: 'Học viên không còn trong lớp này. Tải lại trang để xem danh sách mới.',
  refund_exceeds_paid: 'Số tiền hoàn lớn hơn số đã đóng.',
  void_makes_negative: 'Không huỷ được: phần đã hoàn sẽ lớn hơn phần đã đóng. Huỷ khoản hoàn trước.',
  entry_already_voided: 'Khoản này đã được huỷ trước đó.',
  request_conflict: 'Lần lưu trước có thể đã được ghi với nội dung khác. Đóng hộp này và mở Lịch sử để kiểm trước khi ghi lại.',
}

const LOST = 'Mất kết nối, chưa rõ đã lưu hay chưa. Kiểm tra lại số liệu sau khi có mạng rồi lưu lại nếu cần.'
const LOST_ENTRY =
  'Mất kết nối, chưa rõ đã lưu hay chưa. Đừng đóng hộp này, bấm lưu lại: khoản này không bị ghi hai lần. Nếu đã đóng, mở Lịch sử kiểm tra trước khi ghi lại.'

function check(error: PostgrestError | null, lost = LOST) {
  if (!error) return
  if (error.code === '42501') throw new Error('Lớp không tồn tại hoặc không thuộc quyền quản lý của bạn.')
  // supabase-js reports a lost connection as an error without a code: the write may still have been saved.
  if (!error.code) throw new Error(lost)
  throw new Error(ERRORS[error.message] ?? error.message)
}

function useTuitionMutation<TInput>(mutationFn: (input: TInput) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => void qc.invalidateQueries({ queryKey: TUITION_KEY }) })
}

export const useSetClassFee = () =>
  useTuitionMutation(async ({ classId, fee }: { classId: string; fee: number | null }) => {
    check((await supabase.rpc('class_tuition_fee_set', { p_class_id: classId, p_fee: fee })).error)
  })

type OverrideInput = { classId: string; studentId: string; amount: number | null; reason: string | null }

export const useSetOverride = () =>
  useTuitionMutation(async ({ classId, studentId, amount, reason }: OverrideInput) => {
    const args = { p_class_id: classId, p_student_id: studentId, p_amount: amount, p_reason: reason }
    check((await supabase.rpc('tuition_override_set', args)).error)
  })

type EntryInput = {
  requestId: string
  classId: string
  studentId: string
  kind: EntryKind
  amount: number
  paidOn: string
  method: PayMethod
  note: string
}

export const useAddEntry = () =>
  useTuitionMutation(async (input: EntryInput) => {
    const { error } = await supabase.rpc('tuition_entry_add', {
      p_request_id: input.requestId,
      p_class_id: input.classId,
      p_student_id: input.studentId,
      p_kind: input.kind,
      p_amount: input.amount,
      p_paid_on: input.paidOn,
      p_method: input.method,
      p_note: input.note,
    })
    check(error, LOST_ENTRY)
  })

export const useVoidEntry = () =>
  useTuitionMutation(async ({ entryId, reason }: { entryId: string; reason: string }) => {
    check((await supabase.rpc('tuition_entry_void', { p_entry_id: entryId, p_reason: reason })).error)
  })
