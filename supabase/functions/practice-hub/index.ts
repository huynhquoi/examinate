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

  // ─── VÌ SAO `parts`/`hasListening` ĐI QUA RPC, KHÔNG PHẢI `.select()` THẲNG ──
  //
  // Bản trước đọc `questions.select('exam_id, part').in('exam_id', examIds)`.
  // PostgREST cắt ở 1000 hàng và KHÔNG báo đã cắt — 10 đề x 200 câu = 2000 hàng,
  // nên 4/10 đề trả `parts=[]` và học sinh thấy màn hình chọn part TRỐNG. Trần đó
  // chia cho 200 câu/đề = hỏng từ đề thứ 6.
  //
  // `practice_hub_exam_parts` gộp ở Postgres, trả ĐÚNG MỘT HÀNG MỖI ĐỀ → trần 1000
  // nghĩa là 1000 đề. Nó cũng nuốt luôn truy vấn `question_groups` cũ (cùng bảng,
  // cùng lượt đọc). Xem migration 20260923090000 để biết đầy đủ lý lẽ.
  //
  // `practice_attempts` giữ nguyên `.select()` thẳng: đếm lượt CỦA MỘT HỌC SINH
  // nên số hàng bị chặn bởi số lượt em đó đã nộp, không nhân theo số đề.
  const [partsRes, attemptsRes] = await Promise.all([
    admin.rpc('practice_hub_exam_parts', { p_exam_ids: examIds }),
    admin
      .from('practice_attempts')
      .select('exam_id')
      .eq('student_id', identity.studentId)
      .in('exam_id', examIds)
      .not('submitted_at', 'is', null),
  ])

  for (const res of [partsRes, attemptsRes]) {
    if (res.error) {
      console.error(`practice-hub: doc du lieu tong hop loi ${res.error.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
  }

  type PartsRow = { exam_id: string; parts: number[] | null; has_listening: boolean }
  const partsByExam = new Map<string, PartsRow>(
    ((partsRes.data ?? []) as PartsRow[]).map((r) => [r.exam_id, r]),
  )

  const practiceCountByExam = new Map<string, number>()
  for (const a of attemptsRes.data ?? []) {
    practiceCountByExam.set(a.exam_id, (practiceCountByExam.get(a.exam_id) ?? 0) + 1)
  }

  return json({
    studentName: identity.fullName,
    exams: (exams ?? []).map((e) => {
      // Đề chưa nhập group nào KHÔNG có hàng trong kết quả gộp — `parts: []` +
      // `hasListening: false` là câu trả lời đúng cho ca đó, không phải lỗi.
      const agg = partsByExam.get(e.id)
      return {
        id: e.id,
        title: e.title,
        parts: agg?.parts ?? [],
        hasListening: agg?.has_listening ?? false,
        practiceCount: practiceCountByExam.get(e.id) ?? 0,
      }
    }),
  })
})
