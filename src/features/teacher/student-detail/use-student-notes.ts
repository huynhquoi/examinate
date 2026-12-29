import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { NOT_YOURS } from '../use-practice-stats'
import { callStudentRpc } from './use-student-detail'

export type StudentNote = {
  id: string
  content: string
  author_name: string
  is_mine: boolean
  created_at: string
  updated_at: string
}

export const NOTE_MAX = 2000

const notesKey = (studentId: string) => ['teacher', 'student-notes', studentId] as const

const NOTE_GONE = 'Ghi chú này không còn, hoặc bạn không còn quyền sửa.'

export const useStudentNotes = (studentId: string) =>
  useQuery({
    queryKey: notesKey(studentId),
    staleTime: 0,
    queryFn: () => callStudentRpc<StudentNote[]>('student_notes_list', { p_student_id: studentId }),
  })

function useNoteMutation<TInput>(studentId: string, mutationFn: (input: TInput) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    // Returned, so a save only ends once the list shows the new text.
    onSettled: () => qc.invalidateQueries({ queryKey: notesKey(studentId) }),
  })
}

// 42501: row level security refused the write, usually because the student has left the class.
const check = (error: { code: string; message: string } | null) => {
  if (error) throw new Error(error.code === '42501' ? NOT_YOURS : error.message)
}

export const useAddNote = (studentId: string) =>
  useNoteMutation(studentId, async (content: string) => {
    const { error } = await supabase.from('student_notes').insert({ student_id: studentId, content })
    check(error)
  })

// Row level security hides other people's rows, so a refused edit or delete touches 0 rows without an error.
export const useEditNote = (studentId: string) =>
  useNoteMutation(studentId, async ({ id, content }: { id: string; content: string }) => {
    const { data, error } = await supabase.from('student_notes').update({ content }).eq('id', id).select('id')
    check(error)
    if (!data?.length) throw new Error(NOTE_GONE)
  })

export const useDeleteNote = (studentId: string) =>
  useNoteMutation(studentId, async (id: string) => {
    const { data, error } = await supabase.from('student_notes').delete().eq('id', id).select('id')
    check(error)
    if (!data?.length) throw new Error(NOTE_GONE)
  })
