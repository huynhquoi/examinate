/**
 * Test Edge Function `edit-exam` — trang sửa đề đã nhập.
 *
 * SÁU THỨ FILE NÀY BẢO VỆ:
 *
 *   1. `action=read` là LỐI RA THỨ HAI của `correct_answer` trong cả hệ thống.
 *      Gác duy nhất là quyền sở hữu đề. Thiếu nó = mọi tài khoản GV đọc được đáp án
 *      của mọi đề. Test cả hai chiều: chủ đề PHẢI thấy, người khác PHẢI không.
 *   2. Cả BỐN action đều kiểm sở hữu — không action nào được quên.
 *   3. Cấu trúc đề khoá cứng: thừa/thiếu/trùng question id đều bị từ chối.
 *   4. Path media phải nằm dưới `examId` của đề này (bằng không: ảnh của GV khác
 *      hiện trong đề mình).
 *   5. Đề đang mở (`is_published`) không sửa được — cưỡng chế ở SERVER, không chỉ ở UI.
 *   6. Chấm lại KHÔNG tự động: ghi xong điểm giữ nguyên cho tới khi GV gọi `regrade`.
 *
 * Chạy: npm run verify:edit-exam
 */
import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/edit-exam`
const BUCKET = 'exam-media'
const READING_COUNT = 4

const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

type EditQuestion = {
  id: string
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
  correct_answer: string
  explanation: string | null
}

type EditGroup = {
  id: string
  part: number
  order_index: number
  audio_url: string | null
  audio_duration_seconds: number | null
  image_url: string | null
  passages: string[]
  transcript: string | null
  questions: EditQuestion[]
}

/** Mọi hình dạng body mà bốn action trả về. Khai tường minh thay vì `any`. */
type ResBody = {
  error?: string
  message?: string
  ok?: boolean
  answers_changed?: boolean
  submitted_count?: number
  regraded?: number
  changed?: number
  skipped?: number
  exam?: { id: string; title: string; is_published: boolean }
  groups?: EditGroup[]
  attempts?: { total: number; submitted: number; in_progress: number; review_unlocked: number }
  uploads?: { name: string; path: string; token: string }[]
}

type Res = { status: number; text: string; json: ResBody | null }

async function signIn(email: string, password: string): Promise<{ token: string; userId: string }> {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) throw new Error(`đăng nhập ${email}: ${error?.message}`)
  return { token: data.session.access_token, userId: data.user!.id }
}

async function call(action: string, body: unknown, token?: string): Promise<Res> {
  const res = await fetch(`${FN}?action=${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json: ResBody | null = null
  try {
    json = JSON.parse(text)
  } catch {
    /* giữ text để soi */
  }
  return { status: res.status, text, json }
}

/**
 * Bảng quy đổi phải có dòng cho mọi raw mà test chạm tới, bằng không
 * `regrade_exam_answers` BỎ QUA attempt (có chủ đích) và phép thử chấm lại im lặng
 * không đổi gì. Chỉ chèn dòng CÒN THIẾU, và chỉ xoá đúng những dòng mình chèn —
 * ghi đè bảng thật là làm hỏng mọi suite chấm điểm khác.
 */
async function ensureConversionRows(maxRaw: number): Promise<[string, number][]> {
  const { data } = await admin
    .from('score_conversion')
    .select('section, raw_correct')
    .lte('raw_correct', maxRaw)
  const have = new Set((data ?? []).map((r) => `${r.section}:${r.raw_correct}`))

  const inserted: [string, number][] = []
  const rows: { section: string; raw_correct: number; scaled: number }[] = []
  for (const section of ['listening', 'reading']) {
    for (let raw = 0; raw <= maxRaw; raw++) {
      if (have.has(`${section}:${raw}`)) continue
      rows.push({ section, raw_correct: raw, scaled: 5 + raw * 10 })
      inserted.push([section, raw])
    }
  }
  if (rows.length > 0) await admin.from('score_conversion').insert(rows)
  return inserted
}

async function main() {
  const teacherA = await signIn('gv@examinate.local', 'examinate-dev')
  const teacherB = await signIn('test@gmail.com', '123456')
  const seedTeacherId = await getTeacherId(admin)

  check(
    teacherA.userId === seedTeacherId,
    'fixture: tài khoản A là GV seed',
    `${teacherA.userId.slice(0, 8)} vs ${seedTeacherId.slice(0, 8)}`,
  )
  check(teacherA.userId !== teacherB.userId, 'fixture: hai GV khác nhau')

  const examA = await buildExam(admin, teacherA.userId, '[EDIT] de cua GV A', READING_COUNT)
  const examB = await buildExam(admin, teacherB.userId, '[EDIT] de cua GV B', 1)
  const insertedRows = await ensureConversionRows(READING_COUNT)

  // `buildExam` MỞ đề (các suite khác cần học sinh vào thi được). Trang sửa yêu cầu
  // ngược lại — rút đề xuống mới sửa được. Rút ở đây, và §8 dưới cùng mở lại để
  // kiểm chính cái cổng đó.
  await admin.from('exams').update({ is_published: false }).eq('id', examA.examId)

  const uploadedPaths: string[] = []

  try {
    // ══════════════════════════════════════════════════════════════════════
    // 1. QUYỀN — cả bốn action
    // ══════════════════════════════════════════════════════════════════════

    const noJwt = await call('read', { examId: examA.examId })
    check(noJwt.status === 401, 'read KHÔNG có JWT → 401', `status ${noJwt.status}`)
    check(!noJwt.text.includes('correct_answer'), 'read không JWT → body không có correct_answer')

    const foreign = await call('read', { examId: examA.examId }, teacherB.token)
    check(foreign.status === 403, 'read đề của GV khác → 403', `status ${foreign.status}`)
    check(
      !foreign.text.includes('correct_answer'),
      'read đề của GV khác → body không có correct_answer',
    )

    for (const [action, body] of [
      ['save-group', { examId: examA.examId, group: { id: crypto.randomUUID() }, questions: [{}] }],
      ['upload-media', { examId: examA.examId, fileNames: ['x.png'] }],
      ['regrade', { examId: examA.examId }],
    ] as const) {
      const r = await call(action, body, teacherB.token)
      check(r.status === 403, `${action} đề của GV khác → 403`, `status ${r.status}`)
    }

    const badId = await call('read', { examId: 'khong-phai-uuid' }, teacherA.token)
    check(badId.status === 400, 'examId không phải UUID → 400', `status ${badId.status}`)

    const badAction = await call('khong-ton-tai', { examId: examA.examId }, teacherA.token)
    check(badAction.status === 400, 'action lạ → 400', `status ${badAction.status}`)

    // ══════════════════════════════════════════════════════════════════════
    // 2. ĐỐI CHỨNG — chủ đề PHẢI đọc được đầy đủ
    //
    // Không có khối này thì mọi phép grep ở trên vẫn PASS khi function trả rỗng
    // hoặc 503. Đã sập đúng kiểu đó một lần (HANDOFF §2).
    // ══════════════════════════════════════════════════════════════════════

    const read = await call('read', { examId: examA.examId }, teacherA.token)
    check(read.status === 200, 'ĐỐI CHỨNG: chủ đề read → 200', `status ${read.status}`)
    check(read.text.includes('correct_answer'), 'ĐỐI CHỨNG: payload CÓ correct_answer')
    check(read.text.includes('explanation'), 'ĐỐI CHỨNG: payload CÓ explanation')

    const groups = read.json?.groups ?? []
    check(groups.length === 2, 'ĐỐI CHỨNG: đề có đúng 2 group', `nhận ${groups.length}`)

    const allQuestions = groups.flatMap((g) => g.questions ?? [])
    check(
      allQuestions.length === READING_COUNT + 1,
      `ĐỐI CHỨNG: đề có đúng ${READING_COUNT + 1} câu`,
      `nhận ${allQuestions.length}`,
    )
    check(
      allQuestions.length > 0 && allQuestions.every((q) => typeof q.correct_answer === 'string'),
      'ĐỐI CHỨNG: mọi câu đều có correct_answer',
    )
    check(
      groups.length > 0 && groups.every((g) => Array.isArray(g.questions)),
      'mỗi group mang danh sách câu của chính nó',
    )
    check(
      groups.map((g) => g.part).join(',') === '2,5',
      'group sắp theo (part, order_index)',
      groups.map((g) => g.part).join(','),
    )
    check(
      typeof read.json?.attempts?.total === 'number' &&
        typeof read.json?.attempts?.review_unlocked === 'number',
      'payload mang số liệu attempt để cảnh báo',
    )
    check(read.json?.exam?.is_published === false, 'payload mang cờ is_published')

    const g5 = groups.find((g) => g.part === 5)!
    const g2 = groups.find((g) => g.part === 2)!
    const basePayload = (): {
      examId: string
      group: {
        id: string
        audio_url: string | null
        audio_duration_seconds: number | null
        image_url: string | null
        passages: string[]
        transcript: string | null
      }
      questions: EditQuestion[]
    } => ({
      examId: examA.examId,
      group: {
        id: g5.id,
        audio_url: null,
        audio_duration_seconds: null,
        image_url: null,
        passages: [],
        transcript: null,
      },
      questions: g5.questions.map((q) => ({ ...q })),
    })

    // ══════════════════════════════════════════════════════════════════════
    // 3. KHOÁ CẤU TRÚC
    // ══════════════════════════════════════════════════════════════════════

    const extra = basePayload()
    extra.questions.push({ ...g2.questions[0] })
    const rExtra = await call('save-group', extra, teacherA.token)
    check(rExtra.status === 400, 'THỪA một câu → 400', `status ${rExtra.status}`)

    const missing = basePayload()
    missing.questions.pop()
    const rMissing = await call('save-group', missing, teacherA.token)
    check(rMissing.status === 400, 'THIẾU một câu → 400', `status ${rMissing.status}`)

    const dupe = basePayload()
    dupe.questions[1] = { ...dupe.questions[0] }
    const rDupe = await call('save-group', dupe, teacherA.token)
    check(rDupe.status === 400, 'TRÙNG question id → 400', `status ${rDupe.status}`)

    const empty = { ...basePayload(), questions: [] }
    const rEmpty = await call('save-group', empty, teacherA.token)
    check(rEmpty.status === 400, 'questions rỗng → 400', `status ${rEmpty.status}`)

    // ══════════════════════════════════════════════════════════════════════
    // 4. VALIDATOR ĐƯỜNG SỬA — thứ DB không bắt
    // ══════════════════════════════════════════════════════════════════════

    const blanked = basePayload()
    blanked.questions[0].option_b = ''
    const rBlank = await call('save-group', blanked, teacherA.token)
    check(rBlank.status === 400, 'xoá trắng option_b ở Part 5 → 400', `status ${rBlank.status}`)
    check(
      (rBlank.json?.message ?? '').includes(`Câu ${blanked.questions[0].question_no}`),
      'lỗi validate nói rõ SỐ CÂU',
      rBlank.json?.message,
    )

    const badAnswer = basePayload()
    badAnswer.questions[0].correct_answer = 'Z'
    const rBadAnswer = await call('save-group', badAnswer, teacherA.token)
    check(rBadAnswer.status === 400, 'đáp án ngoài A-D → 400', `status ${rBadAnswer.status}`)

    const p2Bad = {
      examId: examA.examId,
      group: {
        id: g2.id,
        audio_url: g2.audio_url,
        audio_duration_seconds: g2.audio_duration_seconds,
        image_url: null,
        passages: [],
        transcript: null,
      },
      questions: g2.questions.map((q) => ({ ...q, correct_answer: 'D' })),
    }
    const rP2 = await call('save-group', p2Bad, teacherA.token)
    check(rP2.status === 400, 'Part 2 đáp án D → 400', `status ${rP2.status}`)

    // ══════════════════════════════════════════════════════════════════════
    // 5. PATH MEDIA
    // ══════════════════════════════════════════════════════════════════════

    const foreignPath = basePayload()
    foreignPath.group.image_url = `${examB.examId}/anh.png`
    const rForeignPath = await call('save-group', foreignPath, teacherA.token)
    check(
      rForeignPath.status === 400,
      'image_url trỏ sang đề khác → 400',
      `status ${rForeignPath.status}`,
    )

    const traversal = await call(
      'upload-media',
      { examId: examA.examId, fileNames: ['../thoat.png'] },
      teacherA.token,
    )
    check(traversal.status === 400, 'tên file có `..` → 400', `status ${traversal.status}`)

    const up1 = await call('upload-media', { examId: examA.examId, fileNames: ['anh.png'] }, teacherA.token)
    const up2 = await call('upload-media', { examId: examA.examId, fileNames: ['anh.png'] }, teacherA.token)
    check(up1.status === 200 && up2.status === 200, 'upload-media của chủ đề → 200')
    const path1 = up1.json?.uploads?.[0]?.path as string
    const path2 = up2.json?.uploads?.[0]?.path as string
    check(
      typeof path1 === 'string' && path1.startsWith(`${examA.examId}/`),
      'path nằm dưới examId',
      path1,
    )
    check(path1 !== path2, 'cùng tên file hai lần → HAI path khác nhau (không đè)')

    for (const [p, token] of [
      [path1, up1.json?.uploads?.[0]?.token],
      [path2, up2.json?.uploads?.[0]?.token],
    ] as [string, string][]) {
      const { error } = await admin.storage
        .from(BUCKET)
        .uploadToSignedUrl(p, token, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }))
      if (error) throw new Error(`upload fixture "${p}" thất bại: ${error.message}`)
      uploadedPaths.push(p)
    }

    // ══════════════════════════════════════════════════════════════════════
    // 6. GHI THẬT + DỌN MEDIA MỒ CÔI
    // ══════════════════════════════════════════════════════════════════════

    const withImage = basePayload()
    withImage.group.image_url = path1
    withImage.questions[0].explanation = 'giai thich moi'
    const rSave = await call('save-group', withImage, teacherA.token)
    check(rSave.status === 200, 'ĐỐI CHỨNG: payload hợp lệ ghi được', rSave.text.slice(0, 120))
    check(rSave.json?.answers_changed === false, 'đổi explanation → answers_changed = false')

    const { data: after1 } = await admin
      .from('question_groups')
      .select('image_url')
      .eq('id', g5.id)
      .single()
    check(after1?.image_url === path1, 'DB trỏ đúng path ảnh mới')

    const swap = basePayload()
    swap.group.image_url = path2
    swap.questions[0].explanation = 'giai thich moi'
    const rSwap = await call('save-group', swap, teacherA.token)
    check(rSwap.status === 200, 'thay ảnh → 200')

    const listAfter = await admin.storage.from(BUCKET).list(examA.examId)
    const names = (listAfter.data ?? []).map((f) => `${examA.examId}/${f.name}`)
    check(!names.includes(path1), 'ảnh CŨ đã bị xoá khỏi bucket', names.join(', '))
    check(names.includes(path2), 'ĐỐI CHỨNG: ảnh MỚI vẫn còn trong bucket')

    const noMediaChange = basePayload()
    noMediaChange.group.image_url = path2
    noMediaChange.questions[0].explanation = 'lan ba'
    await call('save-group', noMediaChange, teacherA.token)
    const listAgain = await admin.storage.from(BUCKET).list(examA.examId)
    check(
      (listAgain.data ?? []).some((f) => `${examA.examId}/${f.name}` === path2),
      'ĐỐI CHỨNG: không đổi media → không file nào bị xoá',
    )

    // ══════════════════════════════════════════════════════════════════════
    // 7. CHẤM LẠI KHÔNG TỰ ĐỘNG
    // ══════════════════════════════════════════════════════════════════════

    const { data: student } = await admin
      .from('students')
      .insert({ full_name: 'HS edit-exam', created_by: teacherA.userId })
      .select('id')
      .single()

    const answers = [...examA.answerByNo.entries()].filter(([no]) => no >= 101)
    const { data: attempt } = await admin
      .from('exam_attempts')
      .insert({
        exam_id: examA.examId,
        student_id: student!.id,
        status: 'submitted',
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        submitted_at: new Date().toISOString(),
        raw_listening: null,
        raw_reading: answers.length,
        scaled_listening: null,
        scaled_reading: 5,
        total_score: null,
      })
      .select('id')
      .single()

    await admin.from('attempt_answers').insert(
      answers.map(([no, ans]) => ({
        attempt_id: attempt!.id,
        question_id: examA.byNo.get(no)!,
        selected: ans,
        is_correct: true,
      })),
    )

    const readWithAttempt = await call('read', { examId: examA.examId }, teacherA.token)
    check(
      readWithAttempt.json?.attempts?.submitted === 1,
      'read đếm đúng số bài đã nộp',
      String(readWithAttempt.json?.attempts?.submitted),
    )

    // Chuẩn hoá điểm về ĐÚNG thứ bảng quy đổi nói, trước khi đo. Fixture ở trên đặt
    // `scaled_reading` tuỳ tiện; không chuẩn hoá thì lần chấm lại đầu tiên đổi điểm
    // vì fixture sai chứ không vì đáp án đổi, và phép thử mất hết ý nghĩa.
    await call('regrade', { examId: examA.examId }, teacherA.token)
    const { data: baseline } = await admin
      .from('exam_attempts')
      .select('raw_reading, scaled_reading')
      .eq('id', attempt!.id)
      .single()
    check(
      baseline?.raw_reading === answers.length,
      'chuẩn hoá: raw_reading = số câu đúng',
      `${baseline?.raw_reading} / ${answers.length}`,
    )

    // Đổi đáp án câu 101 sang một chữ KHÁC → học sinh chọn đúng cũ nên thành sai.
    const flip = basePayload()
    const q101 = flip.questions.find((q) => q.question_no === 101)!
    const oldAnswer = q101.correct_answer
    q101.correct_answer = oldAnswer === 'A' ? 'B' : 'A'
    flip.group.image_url = path2
    const rFlip = await call('save-group', flip, teacherA.token)
    check(rFlip.status === 200, 'đổi correct_answer → ghi được', rFlip.text.slice(0, 120))
    check(rFlip.json?.answers_changed === true, 'đổi correct_answer → answers_changed = true')
    check(rFlip.json?.submitted_count === 1, 'trả đúng số bài đã nộp để trang GV hỏi')

    const { data: beforeRegrade } = await admin
      .from('exam_attempts')
      .select('raw_reading, scaled_reading')
      .eq('id', attempt!.id)
      .single()
    check(
      beforeRegrade?.raw_reading === baseline?.raw_reading &&
        beforeRegrade?.scaled_reading === baseline?.scaled_reading,
      'GHI XONG MÀ CHƯA BẤM → điểm giữ nguyên (chấm lại KHÔNG tự động)',
      `raw_reading = ${beforeRegrade?.raw_reading}`,
    )

    const rRegrade = await call('regrade', { examId: examA.examId }, teacherA.token)
    check(rRegrade.status === 200, 'regrade → 200', rRegrade.text.slice(0, 120))
    check(rRegrade.json?.regraded === 1, 'chấm lại đúng 1 bài', String(rRegrade.json?.regraded))
    check(rRegrade.json?.changed === 1, 'đếm đúng 1 bài đổi điểm', String(rRegrade.json?.changed))
    check(
      rRegrade.json?.skipped === 0,
      'bảng quy đổi đủ dòng → skipped = 0',
      String(rRegrade.json?.skipped),
    )

    const { data: afterRegrade } = await admin
      .from('exam_attempts')
      .select('raw_reading, scaled_reading')
      .eq('id', attempt!.id)
      .single()
    check(
      afterRegrade?.raw_reading === answers.length - 1,
      'raw_reading giảm đúng 1 sau khi chấm lại',
      `${beforeRegrade?.raw_reading} → ${afterRegrade?.raw_reading}`,
    )

    const rRegrade2 = await call('regrade', { examId: examA.examId }, teacherA.token)
    check(rRegrade2.json?.changed === 0, 'chấm lại lần hai → changed = 0 (idempotent)')

    // ══════════════════════════════════════════════════════════════════════
    // 8. CỔNG `is_published` — CƯỠNG CHẾ Ở SERVER
    // ══════════════════════════════════════════════════════════════════════

    await admin.from('exams').update({ is_published: true }).eq('id', examA.examId)

    const locked = basePayload()
    locked.group.image_url = path2
    const rLocked = await call('save-group', locked, teacherA.token)
    check(rLocked.status === 409, 'đề đang mở → save-group 409', `status ${rLocked.status}`)
    check(
      (rLocked.json?.message ?? '').includes('rút đề'),
      'thông điệp nói rõ phải làm gì',
      rLocked.json?.message,
    )

    const readLocked = await call('read', { examId: examA.examId }, teacherA.token)
    check(readLocked.status === 200, 'ĐỐI CHỨNG: đề đang mở VẪN xem được (chỉ không sửa)')

    const regradeLocked = await call('regrade', { examId: examA.examId }, teacherA.token)
    check(regradeLocked.status === 200, 'ĐỐI CHỨNG: đề đang mở VẪN chấm lại được')

    await admin.from('exams').update({ is_published: false }).eq('id', examA.examId)

    // ══════════════════════════════════════════════════════════════════════
    // 9. TỰ KIỂM BỘ ĐO
    // ══════════════════════════════════════════════════════════════════════
    check(harnessCountsFailures(), 'TỰ KIỂM: harness đếm được FAIL')

    // Dọn attempt: phải hạ status trước — trigger `protect_submitted_attempt` chặn
    // xoá bài đã nộp, kể cả bằng service_role.
    await admin.from('exam_attempts').update({ status: 'expired' }).eq('id', attempt!.id)
    await admin.from('exam_attempts').delete().eq('id', attempt!.id)
    await admin.from('students').delete().eq('id', student!.id)
  } finally {
    if (uploadedPaths.length > 0) await admin.storage.from(BUCKET).remove(uploadedPaths)
    await cleanupExam(admin, examA.examId)
    await cleanupExam(admin, examB.examId)
    for (const [section, raw] of insertedRows) {
      await admin
        .from('score_conversion')
        .delete()
        .eq('section', section)
        .eq('raw_correct', raw)
    }
  }

  process.exit(h.summary('edit-exam đúng'))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
