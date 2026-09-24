/**
 * Test Edge Function `edit-exam` — trang sửa đề đã nhập.
 *
 * BỐN THỨ FILE NÀY BẢO VỆ:
 *
 *   1. `action=read` là LỐI RA THỨ HAI của `correct_answer` trong cả hệ thống.
 *      Gác duy nhất là quyền sở hữu đề. Thiếu nó = mọi tài khoản GV đọc được đáp án
 *      của mọi đề. Test cả hai chiều: chủ đề PHẢI thấy, người khác PHẢI không.
 *   2. Cả BA action đều kiểm sở hữu — không action nào được quên.
 *   3. Cấu trúc đề khoá cứng: thừa/thiếu/trùng question id đều bị từ chối.
 *   4. Path media phải nằm dưới `examId` của đề này (bằng không: ảnh của GV khác
 *      hiện trong đề mình).
 *
 * Phase 01 đã gỡ action `regrade` cùng cổng "đề đang mở không sửa được"
 * (`EDIT_PUBLISHED`, đọc `is_published`) — đề sửa được bất kỳ lúc nào, không còn
 * gì để chấm lại. `read` không còn trả `attempts` (bảng lượt thi đã drop).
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
  dictation_template: string | null
  questions: EditQuestion[]
}

/** Mọi hình dạng body mà ba action trả về. Khai tường minh thay vì `any`. */
type ResBody = {
  error?: string
  message?: string
  ok?: boolean
  exam?: { id: string; title: string; is_disabled: boolean }
  groups?: EditGroup[]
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

  const uploadedPaths: string[] = []

  try {
    // ══════════════════════════════════════════════════════════════════════
    // 1. QUYỀN — cả ba action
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
    check(read.json?.exam?.is_disabled === false, 'payload mang cờ is_disabled (mặc định hiện)')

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
    // 4b. dictation_template (phase 04)
    // ══════════════════════════════════════════════════════════════════════

    const templateOnPart5 = {
      examId: examA.examId,
      group: { ...basePayload().group, dictation_template: 'The [example] here.', part: 5 },
      questions: g5.questions.map((q) => ({ ...q })),
    }
    const rTemplatePart5 = await call('save-group', templateOnPart5, teacherA.token)
    check(
      rTemplatePart5.status === 400,
      'dictation_template trên group Part 5 → 400 (validate-group-edit, trước cả CHECK ở DB)',
      `status ${rTemplatePart5.status} — ${rTemplatePart5.json?.message ?? ''}`,
    )

    const templateNoMarks = {
      examId: examA.examId,
      group: {
        id: g2.id, audio_url: g2.audio_url, audio_duration_seconds: g2.audio_duration_seconds,
        image_url: null, passages: [], transcript: null,
        dictation_template: 'khong co o nao ca', part: 2,
      },
      questions: g2.questions.map((q) => ({ ...q })),
    }
    const rNoMarks = await call('save-group', templateNoMarks, teacherA.token)
    check(rNoMarks.status === 400, 'dictation_template không có ô [ ] nào → 400', `status ${rNoMarks.status}`)

    const templateOk = {
      examId: examA.examId,
      group: {
        id: g2.id, audio_url: g2.audio_url, audio_duration_seconds: g2.audio_duration_seconds,
        image_url: null, passages: [], transcript: null,
        dictation_template: 'Mark your [answer] on the sheet.', part: 2,
      },
      questions: g2.questions.map((q) => ({ ...q })),
    }
    const rTemplateOk = await call('save-group', templateOk, teacherA.token)
    check(rTemplateOk.status === 200, 'ĐỐI CHỨNG: dictation_template hợp lệ trên group Part 2 → 200', `status ${rTemplateOk.status}`)

    const reread = await call('read', { examId: examA.examId }, teacherA.token)
    const g2Reread = (reread.json?.groups ?? []).find((g) => g.part === 2)
    check(
      g2Reread?.dictation_template === 'Mark your [answer] on the sheet.',
      'action=read trả lại ĐÚNG dictation_template vừa lưu',
      String(g2Reread?.dictation_template),
    )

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
    check(rSave.json?.ok === true, 'save-group trả { ok: true }')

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
    // 7. TỰ KIỂM BỘ ĐO
    // ══════════════════════════════════════════════════════════════════════
    check(harnessCountsFailures(), 'TỰ KIỂM: harness đếm được FAIL')
  } finally {
    if (uploadedPaths.length > 0) await admin.storage.from(BUCKET).remove(uploadedPaths)
    await cleanupExam(admin, examA.examId)
    await cleanupExam(admin, examB.examId)
  }

  process.exit(h.summary('edit-exam đúng'))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
