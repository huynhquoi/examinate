/**
 * Test `join-exam` — cửa vào của link lớp.
 *
 * Ba thứ file này bảo vệ:
 *
 *   1. BỐN LÝ DO `link_invalid` TRẢ VỀ CHUỖI GIỐNG NHAU TỪNG BYTE. Không tồn tại /
 *      đã rút / hết hạn / đề chưa mở — phân biệt được là nói cho người dò slug biết
 *      họ đang dò đúng hướng. So sánh cả `text` thô, không chỉ so `error`.
 *
 *   2. DỮ LIỆU SAI DẠNG BỊ CHẶN TRƯỚC KHI TỚI DB. Quan sát được: tên 5000 ký tự với
 *      slug HỢP LỆ phải trả `link_invalid` (403). Nếu nó tới được RPC thì câu trả lời
 *      sẽ là `name_not_in_roster` (404) — hai mã khác nhau, nên phép thử này thật sự
 *      chứng minh được chỗ chặn nằm ở đâu.
 *
 *   3. KHÔNG MESSAGE NÀO LIỆT KÊ TÊN TRONG ROSTER. Nhập lại đúng tên = vào lại bài
 *      cũ, nên tên là credential — gợi ý tên là tặng credential.
 *
 * Chạy: npm run verify:join-exam
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const JOIN = `${env.apiUrl}/functions/v1/join-exam`
const join = (body: unknown) => postFunction(JOIN, body)

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []

async function mkStudent(fullName: string, classLabel: string | null) {
  const { data, error } = await admin
    .from('students')
    .insert({ full_name: fullName, class_label: classLabel, created_by: teacherId })
    .select('id')
    .single()
  if (error) throw new Error(`tạo học sinh thất bại: ${error.message}`)
  studentIds.push(data!.id)
  return data!.id as string
}

async function mkLink(opts: {
  examId: string
  maxUses?: number
  hours?: number
  classLabel?: string | null
  revoked?: boolean
}) {
  const { data, error } = await admin
    .from('exam_links')
    .insert({
      exam_id: opts.examId,
      max_uses: opts.maxUses ?? 5,
      class_label: opts.classLabel ?? null,
      expires_at: new Date(Date.now() + (opts.hours ?? 24) * 3600_000).toISOString(),
      revoked_at: opts.revoked ? new Date().toISOString() : null,
    })
    .select('id, slug')
    .single()
  if (error) throw new Error(`tạo link thất bại: ${error.message}`)
  return data! as { id: string; slug: string }
}

const exam = await buildExam(admin, teacherId, '[JOIN-TEST] Đề Reading-only', 3)
const closedExam = await buildExam(admin, teacherId, '[JOIN-TEST] Đề chưa mở', 2)
await admin.from('exams').update({ is_published: false }).eq('id', closedExam.examId)

try {
  await mkStudent('Nguyen Van A', 'A1')
  await mkStudent('Tran Thi B', 'A1')

  const link = await mkLink({ examId: exam.examId, maxUses: 2 })

  // ── Đường đi thẳng ────────────────────────────────────────────────────────
  console.log('\n══ tên khớp roster ══')
  let token = ''
  {
    // `postFunction` KHÔNG gửi apikey và KHÔNG gửi Authorization — nên chính phép
    // thử này là bằng chứng `verify_jwt = false` có hiệu lực.
    const r = await join({ slug: link.slug, name: 'Nguyen Van A' })
    check(r.status === 200, 'HTTP 200 (không cần JWT, không cần apikey)', String(r.status))
    check(typeof r.json?.token === 'string', 'có token', String(r.json?.token))
    check(r.json?.rejoined === false, 'lần đầu → rejoined = false', String(r.json?.rejoined))
    token = String(r.json?.token ?? '')

    // Function này chỉ trả token. Đề vẫn đi qua `start-attempt` như cũ, nên NEVER #1
    // không có bề mặt mới — nhưng phải CHỨNG MINH, không phải suy luận.
    check(!/correct_answer/i.test(r.text), 'response không có correct_answer')
    check(!/explanation/i.test(r.text), 'response không có explanation')
    check(!r.text.includes('Tran Thi B'), 'response không chứa tên học sinh nào khác')
  }

  // ĐƯỜNG NỐI — đây là chỗ hỏng thầm lặng nhất: mọi suite xanh mà token không dùng
  // được để làm bài.
  {
    const r = await postFunction(`${env.apiUrl}/functions/v1/start-attempt`, { token })
    check(r.status === 200, 'token dùng được với start-attempt', String(r.status))
    const groups = (r.json?.groups ?? []) as unknown[]
    check(groups.length > 0, 'start-attempt trả đề thật', `${groups.length} group`)
    check(!/correct_answer/i.test(r.text), 'payload đề không có correct_answer')
  }

  console.log('\n══ join lại ══')
  {
    const r = await join({ slug: link.slug, name: '  nguyen   VAN a ' })
    check(r.json?.token === token, 'chuẩn hoá tên → CÙNG token', String(r.json?.token))
    check(r.json?.rejoined === true, 'rejoined = true', String(r.json?.rejoined))
  }

  // ── Bốn lý do link_invalid phải KHÔNG phân biệt được ──────────────────────
  console.log('\n══ link_invalid gộp bốn lý do ══')
  {
    const revoked = await mkLink({ examId: exam.examId, revoked: true })
    const expired = await mkLink({ examId: exam.examId, hours: -1 })
    const closed = await mkLink({ examId: closedExam.examId })

    const cases: [string, string][] = [
      ['slug không tồn tại', crypto.randomUUID()],
      ['link đã rút', revoked.slug],
      ['link hết hạn', expired.slug],
      ['đề chưa mở', closed.slug],
    ]
    const bodies: string[] = []
    for (const [label, slug] of cases) {
      const r = await join({ slug, name: 'Nguyen Van A' })
      check(r.status === 403, `${label} → 403`, String(r.status))
      check(r.json?.error === 'link_invalid', `${label} → link_invalid`, String(r.json?.error))
      bodies.push(r.text)
    }
    check(
      new Set(bodies).size === 1,
      'bốn lý do trả response GIỐNG NHAU TỪNG BYTE',
      `${new Set(bodies).size} chuỗi khác nhau`,
    )
  }

  // ── Sai dạng dữ liệu: chặn TRƯỚC khi tới DB ───────────────────────────────
  //
  // Slug HỢP LỆ ở mọi case dưới đây. Nếu request tới được RPC thì tên rác sẽ ra
  // `name_not_in_roster` (404) — nên 403 chứng minh nó bị chặn ở tầng dạng dữ liệu.
  console.log('\n══ body rác ══')
  {
    for (const [label, name] of [
      ['tên rỗng', ''],
      ['tên chỉ có khoảng trắng', '     '],
      ['tên 5000 ký tự', 'x'.repeat(5000)],
    ] as [string, string][]) {
      const r = await join({ slug: link.slug, name })
      check(r.status === 403, `${label} → 403, KHÔNG tới DB`, String(r.status))
      check(r.json?.error === 'link_invalid', `${label} → link_invalid`, String(r.json?.error))
    }

    const r1 = await join({ slug: 'khong-phai-uuid', name: 'Nguyen Van A' })
    check(r1.status === 403, 'slug không phải UUID → 403', String(r1.status))

    const r2 = await join({ slug: link.slug })
    check(r2.status === 403, 'thiếu name → 403', String(r2.status))

    const r3 = await join({ slug: link.slug, name: 42 })
    check(r3.status === 403, 'name là số → 403', String(r3.status))

    // JSON hợp lệ nhưng không phải object: `.slug` là `undefined`, không phải crash.
    const r4 = await join('cung-la-json-hop-le')
    check(r4.status === 403, 'body là chuỗi JSON → 403, không 500', String(r4.status))

    // Nhánh 400 thật sự: bytes KHÔNG parse được. `postFunction` luôn `JSON.stringify`
    // nên không chạm tới đây được — phải fetch thô.
    const raw = await fetch(JOIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ khong phai json',
    })
    check(raw.status === 400, 'bytes không parse được JSON → 400', String(raw.status))

    const r5 = await join(null)
    check(r5.status < 500, 'body null → 4xx, không 500', String(r5.status))
  }

  // ── Tên không khớp ────────────────────────────────────────────────────────
  console.log('\n══ tên không khớp roster ══')
  {
    const r = await join({ slug: link.slug, name: 'Khong Co Ai Ten Nay' })
    check(r.status === 404, 'HTTP 404', String(r.status))
    check(r.json?.error === 'name_not_in_roster', 'name_not_in_roster', String(r.json?.error))
    check(!r.text.includes('Nguyen Van A'), 'message KHÔNG liệt kê tên nào trong roster')
    check(!r.text.includes('Tran Thi B'), 'message KHÔNG gợi ý tên gần giống')
    check(/có dấu/.test(String(r.json?.message)), 'message nói rõ luật gõ tên (có dấu)')
  }

  // ── Cap ───────────────────────────────────────────────────────────────────
  console.log('\n══ cap max_uses ══')
  {
    // link `maxUses = 2`: A đã dùng 1. B dùng nốt, rồi một em nữa phải bị chặn.
    await join({ slug: link.slug, name: 'Tran Thi B' })
    await mkStudent('Le Van C', 'A1')
    const r = await join({ slug: link.slug, name: 'Le Van C' })
    check(r.status === 403, 'link đầy → 403', String(r.status))
    check(r.json?.error === 'link_full', 'link_full — KHÁC link_invalid', String(r.json?.error))
    check(
      /giáo viên/i.test(String(r.json?.message)),
      'message nói em ấy phải làm gì (báo GV)',
      String(r.json?.message),
    )
  }

  // ── Trùng tên ─────────────────────────────────────────────────────────────
  console.log('\n══ hai em cùng tên ══')
  {
    const roomy = await mkLink({ examId: exam.examId, maxUses: 50 })
    await mkStudent('Pham Duy Trung', 'A1')
    await mkStudent('PHAM  duy Trung', 'A1')
    const r = await join({ slug: roomy.slug, name: 'Pham Duy Trung' })
    check(r.status === 404, 'HTTP 404', String(r.status))
    check(r.json?.error === 'name_ambiguous', 'name_ambiguous', String(r.json?.error))
    check(!/HS|Trung/.test(String(r.json?.message)), 'message không nhắc tên nào')
  }

  // ── class_label ───────────────────────────────────────────────────────────
  console.log('\n══ link gán lớp ══')
  {
    const b2 = await mkLink({ examId: exam.examId, classLabel: 'B2', maxUses: 50 })
    const r = await join({ slug: b2.slug, name: 'Nguyen Van A' })
    check(r.json?.error === 'name_not_in_roster', 'em lớp A1 với link lớp B2 → bị chặn', String(r.json?.error))

    await mkStudent('Do Thi D', 'B2')
    const ok = await join({ slug: b2.slug, name: 'Do Thi D' })
    check(ok.status === 200, 'ĐỐI CHỨNG: em đúng lớp B2 vào được', String(ok.status))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  // Thứ tự BẮT BUỘC: attempt → link → student → đề. `link_id` và `student_id` đều là
  // FK `on delete restrict`, nên đảo thứ tự là 23503 và để lại rác.
  for (const examId of [exam.examId, closedExam.examId]) {
    await admin.from('exam_attempts').update({ status: 'expired' }).eq('exam_id', examId)
    await admin.from('exam_attempts').delete().eq('exam_id', examId)
    await admin.from('exam_links').delete().eq('exam_id', examId)
  }
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
}

process.exit(h.summary('join-exam đúng'))
