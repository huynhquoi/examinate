import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { buildImportPayload } from './exam-import/build-import-payload.ts'
import { buildValidExamFixture } from './exam-import/build-valid-exam-fixture.ts'
import type { ParsedWorkbook } from './exam-import/exam-import-types.ts'
import { getTeacherId } from './exam-fixtures.ts'
import { readLocalSupabaseEnv } from './local-supabase-env.ts'

export const env = readLocalSupabaseEnv()
export const FN = `${env.apiUrl}/functions/v1/edit-exam`
export const admin: SupabaseClient = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

export type Res = { status: number; text: string; json: Record<string, any> | null } // eslint-disable-line @typescript-eslint/no-explicit-any -- response shape is asserted field by field

export async function signIn(email: string, password: string): Promise<string> {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) throw new Error(`đăng nhập ${email}: ${error?.message}`)
  return data.session.access_token
}

export async function xlsxCall(
  action: 'xlsx-preview' | 'xlsx-apply',
  parts: { examId: string; file?: Uint8Array | string; diffHash?: string },
  token?: string,
): Promise<Res> {
  const form = new FormData()
  form.append('examId', parts.examId)
  if (parts.file !== undefined) form.append('file', new Blob([parts.file]), 'de.xlsx')
  if (parts.diffHash) form.append('diffHash', parts.diffHash)
  const res = await fetch(`${FN}?action=${action}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  const text = await res.text()
  let json: Res['json'] = null
  try {
    json = JSON.parse(text)
  } catch {
    // Non-JSON body: caller inspects status/text.
  }
  return { status: res.status, text, json }
}

export const fixture = (): ParsedWorkbook => {
  const base = buildValidExamFixture()
  return { groups: base.groups, questions: base.questions }
}

export async function importFixtureExam(title: string): Promise<{ examId: string; teacherId: string }> {
  const teacherId = await getTeacherId(admin)
  const examId = crypto.randomUUID()
  const names = buildValidExamFixture().mediaFiles
  const payload = buildImportPayload(fixture(), {
    title,
    pathByFileName: new Map(names.map((n) => [n, `${examId}/${n}`])),
    audioDurationSeconds: () => 5,
  })
  const { error } = await admin.rpc('import_exam', {
    payload: { exam_id: examId, created_by: teacherId, ...payload },
  })
  if (error) throw new Error(`import_exam thất bại: ${error.message}`)
  return { examId, teacherId }
}

export async function addAttemptFixtures(examId: string, teacherId: string, templateGroupId: string) {
  const { data: student, error } = await admin
    .from('students')
    .insert({ full_name: 'HS fixture verify-xlsx-update', created_by: teacherId })
    .select('id')
    .single()
  if (error || !student) throw new Error(`tạo học sinh thất bại: ${error?.message}`)
  const { data: attempt, error: aErr } = await admin
    .from('practice_attempts')
    .insert({
      exam_id: examId, student_id: student.id, scope: 'full', parts: null,
      started_at: new Date().toISOString(), submitted_at: new Date().toISOString(),
      raw_correct: 1, raw_total: 200, total_score: 10,
    })
    .select('id')
    .single()
  if (aErr || !attempt) throw new Error(`tạo lượt thất bại: ${aErr?.message}`)

  const { data: qs } = await admin.from('questions').select('id, question_no').eq('exam_id', examId).in('question_no', [32, 33, 34])
  const rows = (qs ?? []).map((q) => ({
    attempt_id: attempt.id, question_id: q.id, selected: 'A', is_correct: q.question_no !== 33,
  }))
  const ans = await admin.from('practice_answers').insert(rows)
  if (ans.error) throw new Error(`tạo câu trả lời thất bại: ${ans.error.message}`)
  const dict = await admin.from('dictation_attempts').insert({
    student_id: student.id, exam_id: examId, group_id: templateGroupId, blank_source: 'teacher',
    marked_text: 'old [text]', answers: ['text'], blanks_total: 1, correct_count: 1, duration_seconds: 20,
  })
  if (dict.error) throw new Error(`tạo dictation thất bại: ${dict.error.message}`)
  return { studentId: student.id as string }
}

// Everything a learner owns for this exam; must be byte-identical before and after any content update.
export async function attemptChecksum(examId: string): Promise<string> {
  const [pa, ans, da] = await Promise.all([
    admin.from('practice_attempts').select('*').eq('exam_id', examId).order('id'),
    admin.from('practice_answers').select('*, practice_attempts!inner(exam_id)').eq('practice_attempts.exam_id', examId).order('question_id'),
    admin.from('dictation_attempts').select('*').eq('exam_id', examId).order('id'),
  ])
  return JSON.stringify([pa.data, ans.data, da.data])
}

export async function snapshot(examId: string) {
  const [g, q] = await Promise.all([
    admin.from('question_groups').select('id, part, order_index, audio_url, image_url, audio_duration_seconds, passages, transcript, dictation_template').eq('exam_id', examId).order('id'),
    admin.from('questions').select('id, question_no, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation').eq('exam_id', examId).order('question_no'),
  ])
  return { groups: g.data ?? [], questions: q.data ?? [] }
}

export async function cleanup(examId: string, studentId: string | null): Promise<void> {
  await admin.from('dictation_attempts').delete().eq('exam_id', examId)
  await admin.from('practice_attempts').delete().eq('exam_id', examId)
  if (studentId) await admin.from('students').delete().eq('id', studentId)
  const { error } = await admin.from('exams').delete().eq('id', examId)
  if (error) console.warn(`  ⚠ dọn đề ${examId} thất bại: ${error.message}`)
}
