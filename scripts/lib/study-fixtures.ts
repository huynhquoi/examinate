import type { SupabaseClient } from '@supabase/supabase-js'
import { postFunction } from './exam-fixtures.ts'

export const STUDY_TRANSCRIPT = 'STUDY-TRANSCRIPT-G3'
// Correct answers: 101 A, 102 B, 32 A, 33 B, 34 C, 7 A. Explanations are `STUDY-EXPL-<no>`.
export const STUDY_ANSWERS: Record<number, string> = { 101: 'A', 102: 'B', 32: 'A', 33: 'B', 34: 'C', 7: 'A' }

export type StudyExam = {
  examId: string
  qid: Map<number, string>
  groupIds: { p5a: string; p5b: string; p3: string; p2: string }
}

const q = (group_key: string, no: number, part: number) => ({
  group_key,
  question_no: no,
  part,
  question_text: `Câu study ${no}.`,
  option_a: 'a',
  option_b: 'b',
  option_c: 'c',
  option_d: part === 2 ? null : 'd',
  correct_answer: STUDY_ANSWERS[no],
  explanation: `STUDY-EXPL-${no}`,
})

export async function buildStudyExam(admin: SupabaseClient, teacherId: string, title: string): Promise<StudyExam> {
  const examId = crypto.randomUUID()
  const g = (key: string, part: number, order: number, transcript: string | null = null) => ({
    group_key: key, part, order_index: order, image_url: null, passages: [], transcript,
  })
  const { error } = await admin.rpc('import_exam', {
    payload: {
      exam_id: examId,
      created_by: teacherId,
      title,
      duration_listening: 2700,
      duration_reading: 4500,
      groups: [g('G1', 5, 0), g('G2', 5, 1), g('G3', 3, 0, STUDY_TRANSCRIPT), g('G4', 2, 0, 'STUDY-TRANSCRIPT-G2')],
      questions: [q('G1', 101, 5), q('G2', 102, 5), q('G3', 32, 3), q('G3', 33, 3), q('G3', 34, 3), q('G4', 7, 2)],
    },
  })
  if (error) throw new Error(`import_exam (study) thất bại: ${error.message}`)

  const { data: qs } = await admin.from('questions').select('id, question_no').eq('exam_id', examId)
  const { data: gs } = await admin.from('question_groups').select('id, part, order_index').eq('exam_id', examId)
  const gid = (part: number, order: number) => gs?.find((x) => x.part === part && x.order_index === order)?.id as string
  return {
    examId,
    qid: new Map((qs ?? []).map((r) => [r.question_no as number, r.id as string])),
    groupIds: { p5a: gid(5, 0), p5b: gid(5, 1), p3: gid(3, 0), p2: gid(2, 0) },
  }
}

export type StudyStudent = { id: string; token: string }

// Placeholder roster names with a per-run suffix so a crashed run never leaves a duplicate name behind.
const RUN = Date.now().toString(36)

export function makeStudyStudents(admin: SupabaseClient, apiUrl: string, teacherId: string) {
  const ids: string[] = []
  return {
    async mk(label: string): Promise<StudyStudent> {
      const fullName = `Study Verify ${label} ${RUN}`
      const { data, error } = await admin
        .from('students')
        .insert({ full_name: fullName, created_by: teacherId })
        .select('id')
        .single()
      if (error || !data) throw new Error(`tạo học sinh thất bại: ${error?.message}`)
      ids.push(data.id)
      const join = await postFunction(`${apiUrl}/functions/v1/practice-join`, { name: fullName })
      const token = String(join.json?.identityToken ?? '')
      if (!token) throw new Error(`practice-join không trả token (${join.status})`)
      return { id: data.id, token }
    },
    async cleanup() {
      for (const id of ids) {
        const { error } = await admin.from('students').delete().eq('id', id)
        if (error) console.warn(`  ⚠ dọn học sinh ${id} thất bại: ${error.message}`)
      }
    },
  }
}

export const answersFor = (exam: StudyExam, nos: number[], override: Record<number, string> = {}) =>
  Object.fromEntries(nos.map((n) => [exam.qid.get(n) as string, override[n] ?? STUDY_ANSWERS[n]]))
