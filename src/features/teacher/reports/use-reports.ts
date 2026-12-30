import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { translateOwnershipError } from '../use-practice-stats'
import { ROSTER_KEY } from '../use-students'
import type { Report, ReportComments, ReportListItem } from './report-types'

export const BAD_REPORT_LINK = 'Đường dẫn báo cáo không đúng.'

// Several errors share one code, so the message is the key.
const ERRORS: Record<string, string> = {
  student_has_no_class: 'Học viên chưa có lớp nên chưa tạo được báo cáo.',
  invalid_period: 'Kỳ báo cáo không hợp lệ: cần đủ hai ngày, ngày kết thúc bằng hoặc sau ngày bắt đầu, dài nhất 2 năm.',
  invalid_final_attempt: 'Bài đầu ra không nằm trong kỳ báo cáo. Hãy chọn lại.',
  invalid_comments: 'Nhận xét quá dài hoặc không hợp lệ.',
  invalid_copy_source: 'Báo cáo này thuộc lớp cũ của học viên nên không dùng để tạo bản mới được.',
  report_changed: 'Bản nháp vừa được sửa ở nơi khác nên chưa lưu được. Chữ bạn gõ vẫn còn đây: chép lại phần cần giữ rồi bấm Tải bản mới nhất.',
  report_not_draft: 'Báo cáo này đã được chốt hoặc đã bị xoá ở nơi khác. Chép lại chữ cần giữ rồi bấm Tải bản mới nhất.',
  report_class_changed: 'Học viên đã chuyển lớp nên bản nháp của lớp cũ không lưu hay chốt được nữa. Chép lại chữ cần giữ rồi tạo bản mới ở lớp hiện tại.',
  report_class_gone: 'Lớp của bản nháp này đã bị xoá nên chỉ xoá được bản nháp.',
}

async function callReportRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  // 22P02: the id in the address is not a uuid.
  if (error) throw new Error(ERRORS[error.message] ?? (error.code === '22P02' ? BAD_REPORT_LINK : translateOwnershipError(error)))
  return data as T
}

const listKey = (studentId: string) => [...ROSTER_KEY, 'student-reports', studentId]
const reportKey = (reportId: string) => [...ROSTER_KEY, 'student-report', reportId]
const refreshLists = (qc: QueryClient) => void qc.invalidateQueries({ queryKey: [...ROSTER_KEY, 'student-reports'] })
// A refused write may mean the student changed class, which only the profile tells the editor.
const refreshProfile = (qc: QueryClient) => void qc.invalidateQueries({ queryKey: [...ROSTER_KEY, 'student-profile'] })
const fetchReport = (reportId: string) => callReportRpc<Report>('learning_report_get', { p_report_id: reportId })

export const useStudentReports = (studentId: string) =>
  useQuery({
    queryKey: listKey(studentId),
    staleTime: 0,
    queryFn: () => callReportRpc<ReportListItem[]>('learning_report_list', { p_student_id: studentId }),
  })

// Never cached nor refetched behind the form: only the teacher's own action may replace the draft being typed.
export const useReport = (reportId: string) =>
  useQuery({
    queryKey: reportKey(reportId),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => fetchReport(reportId),
  })

type CreateInput = { studentId: string; from: string | null; to: string | null; copyFrom?: string }

export function useCreateReport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ studentId, from, to, copyFrom }: CreateInput) =>
      callReportRpc<{ id: string; created: boolean }>('learning_report_create', {
        p_student_id: studentId,
        p_from: from,
        p_to: to,
        p_copy_from: copyFrom ?? null,
      }),
    onSuccess: () => refreshLists(qc),
  })
}

export type SaveInput = { from: string; to: string; finalAttemptId: string | null; comments: ReportComments; updatedAt: string }

export function useSaveReport(reportId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: SaveInput) => {
      await callReportRpc('learning_report_save', {
        p_report_id: reportId,
        p_from: input.from,
        p_to: input.to,
        p_final_attempt_id: input.finalAttemptId,
        p_comments: input.comments,
        p_updated_at: input.updatedAt,
      })
      return fetchReport(reportId).catch(() => {
        throw new Error('Đã lưu, nhưng chưa tải lại được số liệu. Bấm Tải bản mới nhất.')
      })
    },
    onSuccess: (report) => {
      qc.setQueryData(reportKey(reportId), report)
      refreshLists(qc)
    },
    onError: () => refreshProfile(qc),
  })
}

export function useFinalizeReport(reportId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (updatedAt: string) => {
      await callReportRpc<number>('learning_report_finalize', { p_report_id: reportId, p_updated_at: updatedAt })
      return fetchReport(reportId).catch(() => {
        throw new Error('Đã chốt, nhưng chưa tải lại được báo cáo. Bấm Huỷ rồi bấm Tải bản mới nhất.')
      })
    },
    onSuccess: (report) => qc.setQueryData(reportKey(reportId), report),
    onError: () => refreshProfile(qc),
    onSettled: () => refreshLists(qc),
  })
}

export function useDeleteDraft() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (reportId: string) => callReportRpc<null>('learning_report_delete_draft', { p_report_id: reportId }),
    onSettled: () => refreshLists(qc),
  })
}
