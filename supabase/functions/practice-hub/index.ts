/**
 * `practice-hub` — thẻ các đề đang mở luyện tập, cho học sinh đã định danh.
 *
 * KHÔNG lọc theo `is_published`. Ca dùng chính là đề CŨ đã đóng chu kỳ thi thật mà
 * GV vẫn mở luyện tập (phase 01, Key Insights) — lọc theo `is_published` là chặn
 * đúng thứ tính năng này ra đời để làm.
 *
 * Trả ĐỀ + số lượt đã luyện, KHÔNG trả lịch sử chi tiết — học sinh xem lịch sử qua
 * `practice-history` (phase 02, action `list`/`detail`), GV xem qua
 * `practice_history`/`practice_weak_questions` (phase 05). Nhiều bản của cùng một
 * báo cáo là thứ không ai cần.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let identityToken: unknown
  try {
    identityToken = (await req.json())?.identityToken
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  const { data: exams, error: examsError } = await admin
    .from('exams')
    .select('id, title, created_at')
    .eq('practice_enabled', true)
    .order('created_at', { ascending: false })

  if (examsError) {
    console.error(`practice-hub: doc exams loi ${examsError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  const examIds = (exams ?? []).map((e) => e.id)
  if (examIds.length === 0) return json({ studentName: identity.fullName, exams: [] })

  // Ba truy vấn cột hẹp, gộp trong JS — không đi qua `fetchExamForClient` vì không
  // cột nào ở đây thuộc nhóm bí mật (chỉ `exam_id`/`part`/tồn tại audio hay không),
  // cùng tiền lệ `result-payload.ts` đọc thẳng `questions.select('id, part')`.
  const [questionsRes, groupsRes, attemptsRes] = await Promise.all([
    admin.from('questions').select('exam_id, part').in('exam_id', examIds),
    admin
      .from('question_groups')
      .select('exam_id')
      .in('exam_id', examIds)
      .not('audio_url', 'is', null),
    admin
      .from('practice_attempts')
      .select('exam_id')
      .eq('student_id', identity.studentId)
      .in('exam_id', examIds)
      .not('submitted_at', 'is', null),
  ])

  for (const res of [questionsRes, groupsRes, attemptsRes]) {
    if (res.error) {
      console.error(`practice-hub: doc du lieu tong hop loi ${res.error.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
  }

  const partsByExam = new Map<string, Set<number>>()
  for (const q of questionsRes.data ?? []) {
    const set = partsByExam.get(q.exam_id) ?? new Set<number>()
    set.add(q.part)
    partsByExam.set(q.exam_id, set)
  }

  const listeningExamIds = new Set((groupsRes.data ?? []).map((g) => g.exam_id))

  const practiceCountByExam = new Map<string, number>()
  for (const a of attemptsRes.data ?? []) {
    practiceCountByExam.set(a.exam_id, (practiceCountByExam.get(a.exam_id) ?? 0) + 1)
  }

  return json({
    studentName: identity.fullName,
    exams: (exams ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      parts: [...(partsByExam.get(e.id) ?? new Set<number>())].sort((a, b) => a - b),
      hasListening: listeningExamIds.has(e.id),
      practiceCount: practiceCountByExam.get(e.id) ?? 0,
    })),
  })
})
