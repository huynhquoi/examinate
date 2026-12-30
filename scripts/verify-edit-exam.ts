import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { isPresignedUrlFor, openMediaStorage } from './lib/media-storage.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/edit-exam`
const READING_COUNT = 4

const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const storage = openMediaStorage('local')
const listExam = (examId: string) => storage.listKeys(`${examId}/`)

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

type ResBody = {
  error?: string
  message?: string
  ok?: boolean
  exam?: { id: string; title: string; is_disabled: boolean }
  groups?: EditGroup[]
  uploads?: { name: string; path: string; url: string; contentType: string }[]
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
    // Non-JSON body: caller inspects status/text.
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

    // Parentheses and quote are what browsers name duplicate downloads; SigV4 must encode them strictly.
    const up1 = await call('upload-media', { examId: examA.examId, fileNames: ["anh (1) 'x'.png"] }, teacherA.token)
    const up2 = await call('upload-media', { examId: examA.examId, fileNames: ["anh (1) 'x'.png"] }, teacherA.token)
    check(up1.status === 200 && up2.status === 200, 'upload-media của chủ đề → 200')
    const path1 = up1.json?.uploads?.[0]?.path as string
    const path2 = up2.json?.uploads?.[0]?.path as string
    check(
      typeof path1 === 'string' && path1.startsWith(`${examA.examId}/`),
      'path nằm dưới examId',
      path1,
    )
    check(path1 !== path2, 'cùng tên file hai lần → HAI path khác nhau (không đè)')
    const up1First = up1.json?.uploads?.[0]
    check(isPresignedUrlFor(up1First?.url, path1), 'url là URL S3 TUYỆT ĐỐI đã ký cho đúng path', up1First?.url)
    check(up1First?.contentType === 'image/png', 'contentType do server quyết theo đuôi file', up1First?.contentType)

    for (const up of [up1.json?.uploads?.[0], up2.json?.uploads?.[0]]) {
      if (!up) throw new Error('upload-media không trả uploads[0]')
      const res = await fetch(up.url, {
        method: 'PUT',
        body: new Uint8Array([1, 2, 3]),
        headers: { 'Content-Type': up.contentType },
      })
      if (!res.ok) throw new Error(`PUT fixture "${up.path}" thất bại: HTTP ${res.status} ${await res.text()}`)
      uploadedPaths.push(up.path)
    }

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

    const names = await listExam(examA.examId)
    check(!names.includes(path1), 'ảnh CŨ đã bị xoá khỏi bucket', names.join(', '))
    check(names.includes(path2), 'ĐỐI CHỨNG: ảnh MỚI vẫn còn trong bucket')

    const noMediaChange = basePayload()
    noMediaChange.group.image_url = path2
    noMediaChange.questions[0].explanation = 'lan ba'
    await call('save-group', noMediaChange, teacherA.token)
    check(
      (await listExam(examA.examId)).includes(path2),
      'ĐỐI CHỨNG: không đổi media → không file nào bị xoá',
    )

    // One file may be referenced by several groups of the same exam.
    const share = await admin.from('question_groups').update({ image_url: path2 }).eq('id', g2.id)
    if (share.error) throw new Error(`Không gắn được ảnh dùng chung: ${share.error.message}`)
    const dropShared = basePayload()
    dropShared.group.image_url = null
    dropShared.questions[0].explanation = 'lan bon'
    const rDropShared = await call('save-group', dropShared, teacherA.token)
    check(rDropShared.status === 200, 'gỡ ảnh khỏi một nhóm → 200', rDropShared.text.slice(0, 120))
    check(
      (await listExam(examA.examId)).includes(path2),
      'ảnh còn nhóm KHÁC dùng → KHÔNG bị xoá khỏi bucket',
    )

    await admin.from('question_groups').update({ image_url: path2 }).eq('id', g5.id)
    await admin.from('question_groups').update({ image_url: null }).eq('id', g2.id)
    const rDropLast = await call('save-group', dropShared, teacherA.token)
    check(rDropLast.status === 200, 'gỡ ảnh khỏi nhóm cuối cùng → 200', rDropLast.text.slice(0, 120))
    check(
      !(await listExam(examA.examId)).includes(path2),
      'ĐỐI CHỨNG: không nhóm nào còn dùng → ảnh bị xoá',
    )

    check(harnessCountsFailures(), 'TỰ KIỂM: harness đếm được FAIL')
  } finally {
    if (uploadedPaths.length > 0) await storage.deleteObjects(uploadedPaths)
    await cleanupExam(admin, examA.examId)
    await cleanupExam(admin, examB.examId)
  }

  process.exit(h.summary('edit-exam đúng'))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
