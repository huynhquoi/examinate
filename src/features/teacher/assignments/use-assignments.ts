import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'
import type { AssignmentKind, AssignmentState, AssignmentStatus } from './assignment-status'

export const ASSIGNMENT_PAGE_SIZE = 20
export const ASSIGNMENTS_KEY = [...ROSTER_KEY, 'assignments'] as const

export type AssignmentTarget = { kind: AssignmentKind; id: string; name: string; word_count: number | null }

export type AssignmentRow = {
  id: string
  class_id: string
  class_name: string
  kind: AssignmentKind
  target_name: string
  target_hidden: boolean
  parts: number[] | null
  new_words: number | null
  due_at: string
  created_at: string
  student_count: number
  done_count: number
  late_count: number
  total: number
}

export type AssignmentProgressRow = {
  student_id: string
  full_name: string
  student_code: string | null
  status: AssignmentStatus
  completed_at: string | null
  words_learned: number | null
  // Practice attempt that completed the assignment. total_score exists only for a whole exam.
  attempt_id: string | null
  total_score: number | null
  correct: number | null
  question_count: number | null
}

export type AssignmentDetail = {
  id: string
  class_id: string
  class_name: string
  class_ended: boolean
  kind: AssignmentKind
  target_id: string
  target_name: string
  target_hidden: boolean
  parts: number[] | null
  new_words: number | null
  due_at: string
  created_at: string
}

export type NewAssignment = {
  classIds: string[]
  kind: AssignmentKind
  targetId: string
  parts: number[] | null
  newWords: number | null
  dueAt: Date
}

const ERRORS: Record<string, string> = {
  due_not_in_future: 'Hạn nộp phải ở sau thời điểm hiện tại.',
  due_before_created: 'Hạn nộp phải sau lúc giao bài.',
  target_unavailable: 'Đề hoặc sổ từ này đang ẩn hoặc không còn nữa. Chọn nội dung khác.',
  invalid_parts: 'Chọn ít nhất một Part, hoặc chọn cả đề.',
  class_ended: 'Lớp đã kết thúc nên không giao thêm bài. Mở lại lớp trước.',
  invalid_classes: 'Chọn từ 1 đến 50 lớp.',
  invalid_new_words: 'Số từ phải từ 1 đến số từ có trong sổ.',
}

function toError({ code, message }: { code: string; message: string }): Error {
  // 22P02: the id in the address bar is not a UUID.
  if (code === '42501' || code === '22P02') return new Error('Lớp hoặc bài giao không tồn tại, hoặc không phải của bạn.')
  return new Error(ERRORS[message] ?? message)
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw toError(error)
  return data as T
}

export function useAssignments(classId: string | null, state: AssignmentState | null, page: number) {
  return useQuery({
    queryKey: [...ASSIGNMENTS_KEY, 'list', classId, state, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const rows = await rpc<AssignmentRow[]>('assignment_list', {
        p_class_id: classId,
        p_state: state,
        p_limit: ASSIGNMENT_PAGE_SIZE,
        p_offset: (page - 1) * ASSIGNMENT_PAGE_SIZE,
      })
      return { rows, total: rows[0]?.total ?? 0 }
    },
  })
}

export function useAssignmentTargets() {
  return useQuery({
    queryKey: [...ASSIGNMENTS_KEY, 'targets'],
    queryFn: () => rpc<AssignmentTarget[]>('assignment_options'),
  })
}

// gcTime 0: a deleted assignment must not stay readable from the cache.
export function useAssignmentDetail(assignmentId: string) {
  return useQuery({
    queryKey: [...ASSIGNMENTS_KEY, 'detail', assignmentId],
    gcTime: 0,
    queryFn: () => rpc<AssignmentDetail>('assignment_detail', { p_assignment_id: assignmentId }),
  })
}

export function useAssignmentProgress(assignmentId: string) {
  return useQuery({
    queryKey: [...ASSIGNMENTS_KEY, 'progress', assignmentId],
    gcTime: 0,
    queryFn: () => rpc<AssignmentProgressRow[]>('assignment_progress', { p_assignment_id: assignmentId }),
  })
}

// The whole roster key: the class overview and class list also count assignments.
function useAssignmentMutation<TInput>(mutationFn: (input: TInput) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }) })
}

export const useCreateAssignment = () =>
  useAssignmentMutation((a: NewAssignment) =>
    rpc('assignment_create_many', {
      p_class_ids: a.classIds,
      p_kind: a.kind,
      p_target_id: a.targetId,
      p_parts: a.parts,
      p_new_words: a.newWords,
      p_due_at: a.dueAt.toISOString(),
    }),
  )

export const useSetAssignmentDue = () =>
  useAssignmentMutation((input: { id: string; dueAt: Date }) =>
    rpc('assignment_set_due', { p_assignment_id: input.id, p_due_at: input.dueAt.toISOString() }),
  )

export function useDeleteAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => rpc('assignment_delete', { p_assignment_id: id }),
    // The results page may still be mounted: refetching the deleted id would only return 403.
    onSettled: (_data, error, id) =>
      void qc.invalidateQueries({ queryKey: ROSTER_KEY, predicate: (q) => !!error || !q.queryKey.includes(id) }),
  })
}
