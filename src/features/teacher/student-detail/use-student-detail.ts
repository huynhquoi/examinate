import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { AssignmentKind, AssignmentStatus } from '../assignments/assignment-status'
import { ASSIGNMENTS_KEY } from '../assignments/use-assignments'
import type { PersonStatus } from '../people/people-status'
import { translateOwnershipError } from '../use-practice-stats'
import { ROSTER_KEY, type StudentSummary } from '../use-students'
import type { CalendarDay } from './calendar-weeks'
import type { QuestionLabel } from './question-label'

export type StudentProfile = StudentSummary & {
  class_name: string | null
  teacher_name: string | null
  account_status: PersonStatus
  last_activity_at: string | null
  target_total: number | null
  entry_total: number | null
  entry_listening: number | null
  entry_reading: number | null
  // YYYY-MM-DD
  class_starts_on: string | null
  class_ends_on: string | null
}

export type ScorePoint = {
  attempt_id: string
  exam_title: string
  submitted_at: string
  total: number
  listening: number
  reading: number
}

export type StudentOverview = {
  submitted: number
  submitted_full: number
  parts: { part: number; correct: number; total: number }[]
  // Oldest first, the last 20 full tests.
  trend: ScorePoint[]
}

export type LabelledQuestion = {
  question_id: string
  question_no: number
  part: number
  exam_id: string
  exam_title: string
  attempts: number
  wrong: number
  last_at: string
  label: QuestionLabel
}

export type StudentAssignment = {
  id: string
  kind: AssignmentKind
  title: string
  parts: number[] | null
  new_words: number | null
  words_learned: number | null
  due_at: string
  completed_at: string | null
  is_hidden: boolean
  status: AssignmentStatus
}

export type StudentVocab = {
  total: number
  due: number
  learning: number
  remembered: number
  // Seven days from today; overdue cards count as today.
  due_days: { day: string; count: number }[]
  // Reviews graded 1 to 4, only those done since the grade is stored.
  ratings: number[]
}

export type StudentCalendar = {
  // 84 days, oldest first, the last one is today.
  days: CalendarDay[]
  streak: { current: number; longest: number }
}

export const LABELS_PAGE_SIZE = 20
export const BAD_LINK = 'Đường dẫn học viên không đúng.'

export async function callStudentRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  // 22P02: the id in the address is not a uuid, so no such student can exist.
  if (error) throw new Error(error.code === '22P02' ? BAD_LINK : translateOwnershipError(error))
  return data as T
}

// Students submit work without touching the roster key, so nothing here is kept as fresh.
export const useStudentProfile = (studentId: string) =>
  useQuery({
    queryKey: [...ROSTER_KEY, 'student-profile', studentId],
    staleTime: 0,
    queryFn: () => callStudentRpc<StudentProfile | null>('student_profile_header', { p_student_id: studentId }),
  })

export const useStudentOverview = (studentId: string) =>
  useQuery({
    queryKey: [...ROSTER_KEY, 'student-overview', studentId],
    staleTime: 0,
    queryFn: () => callStudentRpc<StudentOverview>('student_overview', { p_student_id: studentId }),
  })

export const useStudentVocab = (studentId: string) =>
  useQuery({
    queryKey: [...ROSTER_KEY, 'student-vocab', studentId],
    staleTime: 0,
    queryFn: () => callStudentRpc<StudentVocab>('student_vocab_overview', { p_student_id: studentId }),
  })

export const useStudentCalendar = (studentId: string) =>
  useQuery({
    queryKey: [...ROSTER_KEY, 'student-calendar', studentId],
    staleTime: 0,
    queryFn: () => callStudentRpc<StudentCalendar>('student_activity_calendar', { p_student_id: studentId }),
  })

export const useStudentQuestionLabels = (studentId: string, examId: string | null, page: number) =>
  useQuery({
    queryKey: [...ROSTER_KEY, 'student-question-labels', studentId, examId, page],
    staleTime: 0,
    placeholderData: keepPreviousData,
    queryFn: () =>
      callStudentRpc<{ total: number; rows: LabelledQuestion[] }>('student_question_labels', {
        p_student_id: studentId,
        p_exam_id: examId,
        p_limit: LABELS_PAGE_SIZE,
        p_offset: (page - 1) * LABELS_PAGE_SIZE,
      }),
  })

export const useStudentAssignments = (studentId: string) =>
  useQuery({
    queryKey: [...ASSIGNMENTS_KEY, 'student', studentId],
    staleTime: 0,
    queryFn: () => callStudentRpc<StudentAssignment[]>('student_assignment_list', { p_student_id: studentId }),
  })
