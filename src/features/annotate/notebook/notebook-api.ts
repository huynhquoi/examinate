import { supabase } from '@/lib/supabase-client'
import type { Note, NoteContent } from './notebook-types'

const TABLE = 'teacher_question_notes'
const CHECK_VIOLATION = '23514'

type Row = { question_id: string; part: number; question_no: number; content: NoteContent }

export async function listExamNotes(examId: string): Promise<Note[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('question_id, part, question_no, content')
    .eq('exam_id', examId)
    .order('question_no')
    .returns<Row[]>()
  if (error) throw new Error('Không tải được sổ ghi chú.')
  return data.map((r) => ({ questionId: r.question_id, part: r.part, questionNo: r.question_no, content: r.content }))
}

export async function writeNote(userId: string | null, questionId: string, content: NoteContent | null): Promise<void> {
  // Another tab may have switched accounts: never write one teacher's text into another's notebook.
  const { data } = await supabase.auth.getSession()
  if (userId === null || data.session?.user.id !== userId) throw new Error('Chưa lưu: phiên đăng nhập đã đổi.')
  const { error } =
    content === null
      ? await supabase.from(TABLE).delete().eq('user_id', userId).eq('question_id', questionId)
      : await supabase
          .from(TABLE)
          .upsert({ user_id: userId, question_id: questionId, content }, { onConflict: 'user_id,question_id' })
  if (!error) return
  throw new Error(error.code === CHECK_VIOLATION ? 'Ghi chú quá dài, hãy rút gọn.' : 'Lưu lỗi.')
}
