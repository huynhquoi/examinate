import { createClient } from '@supabase/supabase-js'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { fixtureToXlsx } from './lib/exam-import/fixture-to-xlsx.ts'
import { GROUPS_HEADER } from './lib/exam-import/parse-workbook.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { isPresignedUrlFor, openMediaStorage } from './lib/media-storage.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/import-exam`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const storage = openMediaStorage('local')

const h = makeHarness()
const check = h.want

async function signIn(email: string, password: string): Promise<string> {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) throw new Error(`đăng nhập ${email}: ${error?.message}`)
  return data.session.access_token
}

type Rows = ReturnType<typeof buildValidExamFixture>
type Fixture = Pick<Rows, 'groups' | 'questions'>

const toXlsx = fixtureToXlsx

type Res = { status: number; text: string; json: Record<string, unknown> | null }

async function post(url: string, init: RequestInit, token?: string): Promise<Res> {
  const res = await fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    // Non-JSON body: caller inspects status/text.
  }
  return { status: res.status, text, json }
}

const readCall = async (bytes: Uint8Array | string, mediaNames: string[], token?: string) => {
  const form = new FormData()
  form.append(
    'file',
    typeof bytes === 'string' ? new Blob([bytes]) : new Blob([bytes]),
    'de.xlsx',
  )
  form.append('mediaNames', JSON.stringify(mediaNames))
  return post(`${FN}?action=read`, { method: 'POST', body: form }, token)
}

const jsonCall = (action: string, body: unknown, token?: string) =>
  post(
    `${FN}?action=${action}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    token,
  )

const fixture = (): Fixture => {
  const base = buildValidExamFixture()
  return { groups: base.groups, questions: base.questions }
}

const fakeDurations = (names: string[]) =>
  Object.fromEntries(names.filter((n) => n.endsWith('.mp3')).map((n, i) => [n, 5 + (i % 7)]))

const createdExams: string[] = []

try {
  const token = await signIn('gv@examinate.local', 'examinate-dev')
  const otherToken = await signIn('test@gmail.com', '123456')
  const { data: users } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 })
  const gvId = users.users.find((u) => u.email === 'gv@examinate.local')?.id
  const otherId = users.users.find((u) => u.email === 'test@gmail.com')?.id
  check(!!gvId && !!otherId, 'đọc được id hai GV seed')

  const fx = fixture()
  const media = buildValidExamFixture().mediaFiles
  const bytes = await toXlsx(fx)

  console.log('\n══ không có JWT ══')
  {
    const r = await readCall(bytes, media)
    check(r.status === 401, 'read không token → 401', String(r.status))
    check(!/group_key|question_no/.test(r.text), 'không lộ gì về đề', r.text.slice(0, 70))

    const up = await jsonCall('upload', { fileNames: ['a.mp3'] })
    check(up.status === 401, 'upload không token → 401', String(up.status))

    const im = await jsonCall('import', { examId: crypto.randomUUID(), title: 'x' })
    check(im.status === 401, 'import không token → 401', String(im.status))

    const bad = await readCall(bytes, media, 'khong-phai-jwt')
    check(bad.status === 401, 'token rác → 401', String(bad.status))
  }

  console.log('\n══ read: file hợp lệ + đủ media ══')
  {
    const r = await readCall(bytes, media, token)
    check(r.status === 200, 'trả 200', String(r.status))
    check(r.json?.ok === true, 'ok = true', JSON.stringify(r.json?.issues ?? []).slice(0, 120))
    const summary = r.json?.summary as { totalQuestions: number; parts: { part: number; audioFiles: number }[] }
    check(summary.totalQuestions === 200, 'đếm 200 câu', String(summary.totalQuestions))
    const p2 = summary.parts.find((p) => p.part === 2)
    check(p2?.audioFiles === 25, 'Part 2 có 25 file audio (một file mỗi câu)', String(p2?.audioFiles))
    check((r.json?.missingMedia as string[]).length === 0, 'không thiếu media')
    check((r.json?.mediaFiles as string[]).length === media.length,
      `liệt kê đủ ${media.length} file đề tham chiếu`,
      String((r.json?.mediaFiles as string[]).length))
    check(Array.isArray(r.json?.groups) && Array.isArray(r.json?.questions),
      'trả rows để client điền vào UI')
  }

  console.log('\n══ read: chưa chọn media ══')
  {
    const r = await readCall(bytes, [], token)
    check(r.json?.ok === false, 'ok = false vì thiếu media')
    check((r.json?.missingMedia as string[]).length === media.length,
      'liệt kê ĐỦ file còn thiếu', String((r.json?.missingMedia as string[]).length))
    check(r.json?.issueCount === 0, 'KHÔNG báo lỗi cấu trúc giả', String(r.json?.issueCount))
  }

  console.log('\n══ lỗi kèm số dòng Excel ══')
  {
    const broken = fixture()
    const target = broken.questions.find((q) => q.questionNo === 105)!
    target.answerCheck = target.answer === 'A' ? 'B' : 'A'

    const r = await readCall(await toXlsx(broken), media, token)
    check(r.json?.ok === false, 'ok = false')
    const issues = r.json?.issues as { sheet: string; row: number | null; message: string }[]
    const mismatch = issues.find((i) => /ĐÁP ÁN LỆCH/.test(i.message))
    check(!!mismatch, 'bắt được đáp án lệch (luật answer_check)')
    check(mismatch?.row === target.excelRow, 'kèm ĐÚNG số dòng Excel',
      `${mismatch?.row} vs ${target.excelRow}`)
    check(mismatch?.sheet === 'Questions', 'kèm tên sheet', String(mismatch?.sheet))
  }

  console.log('\n══ file không dùng được ══')
  {
    const junk = await readCall('day khong phai xlsx', [], token)
    check(junk.status === 400, 'file rác → 400', String(junk.status))
    check(/\.xlsx/i.test(String(junk.json?.message)), 'nói rõ phải là .xlsx thật')

    const wrong: string[] = [...GROUPS_HEADER]
    wrong[2] = 'thu_tu'
    const r = await readCall(await toXlsx(fixture(), wrong), [], token)
    check(r.status === 400, 'sai header → 400', String(r.status))
    check(/cột 3/.test(String(r.json?.message)), 'nói rõ cột nào sai',
      String(r.json?.message).split('\n')[0])
  }

  console.log('\n══ upload URL ══')
  let plan: { examId: string; uploads: { name: string; path: string; url: string; contentType: string }[] }
  {
    const r = await jsonCall('upload', { fileNames: media }, token)
    check(r.status === 200, 'trả 200', String(r.status))
    plan = r.json as typeof plan
    check(/^[0-9a-f-]{36}$/i.test(plan.examId), 'server sinh examId', plan.examId)
    check(plan.uploads.length === media.length, `cấp đủ ${media.length} URL`,
      String(plan.uploads.length))
    check(plan.uploads.every((u) => u.path === `${plan.examId}/${u.name}`),
      'mọi path nằm dưới examId', plan.uploads[0]?.path)
    check(plan.uploads.every((u) => isPresignedUrlFor(u.url, u.path)),
      'mỗi file một URL S3 TUYỆT ĐỐI đã ký cho đúng path', plan.uploads[0]?.url)
    check(plan.uploads.every((u) => /^(audio|image)\//.test(u.contentType)),
      'mỗi file có contentType do server quyết', plan.uploads[0]?.contentType)

    const first = plan.uploads[0]
    const put = await fetch(first.url, { method: 'PUT', body: new Uint8Array([1]), headers: { 'Content-Type': first.contentType } })
    check(put.ok, 'PUT qua URL đã ký lên được thật', `HTTP ${put.status}`)
    const stored = await storage.headObject(first.path)
    check(stored?.contentType === first.contentType, 'object nằm trong bucket với đúng Content-Type',
      String(stored?.contentType))
    await storage.deleteObjects([first.path])

    const evil = await jsonCall('upload', { fileNames: ['../khac/a.mp3'] }, token)
    check(evil.status === 400, 'tên file có ".." → 400', String(evil.status))
  }

  console.log('\n══ path media không thuộc đề ══')
  {
    const stolen = Object.fromEntries(media.map((n) => [n, `${crypto.randomUUID()}/${n}`]))
    const r = await jsonCall('import', {
      examId: plan.examId,
      title: '[WEB] De cuop media',
      groups: fx.groups,
      questions: fx.questions,
      mediaPaths: stolen,
      durations: fakeDurations(media),
    }, token)
    check(r.status === 400, 'từ chối path của đề khác → 400', String(r.status))
    check(/không thuộc đề này/.test(String(r.json?.message)), 'nói rõ lý do',
      String(r.json?.message).slice(0, 80))
  }

  console.log('\n══ import thành công ══')
  const mediaPaths = Object.fromEntries(media.map((n) => [n, `${plan.examId}/${n}`]))
  {
    const r = await jsonCall('import', {
      examId: plan.examId,
      title: '[WEB] De nhap qua web',
      groups: fx.groups,
      questions: fx.questions,
      mediaPaths,
      durations: fakeDurations(media),
    }, token)
    check(r.json?.ok === true, 'import thành công', JSON.stringify(r.json).slice(0, 160))
    createdExams.push(plan.examId)

    const { data: exam } = await admin
      .from('exams').select('title, created_by, is_disabled').eq('id', plan.examId).single()
    check(exam?.created_by === gvId, 'created_by = GV ĐANG ĐĂNG NHẬP (từ JWT)', String(exam?.created_by))
    check(exam?.created_by !== otherId, 'ĐỐI CHỨNG: KHÔNG phải GV kia')
    check(r.json?.isDisabled === false, 'response báo đề đang hiện')
    check(exam?.is_disabled === false, 'đề mới HIỆN NGAY (is_disabled mặc định false)', String(exam?.is_disabled))

    const { count: qCount } = await admin
      .from('questions').select('*', { count: 'exact', head: true }).eq('exam_id', plan.examId)
    check(qCount === 200, 'ghi đủ 200 câu', String(qCount))

    const { data: audio } = await admin
      .from('question_groups').select('part, audio_url, audio_duration_seconds')
      .eq('exam_id', plan.examId).not('audio_url', 'is', null)
    check(audio?.length === 54, 'đúng 54 group có audio', String(audio?.length))
    check(new Set((audio ?? []).map((g) => g.audio_url)).size === 54,
      'không group nào dùng lại file của group khác')
    check((audio ?? []).every((g) => String(g.audio_url).startsWith(`${plan.examId}/`)),
      'audio_url nằm trong thư mục của đề')
    check((audio ?? []).every((g) => (g.audio_duration_seconds ?? 0) > 0),
      'mọi group audio có duration')
  }

  console.log('\n══ cách ly giữa hai GV ══')
  {
    const p2 = (await jsonCall('upload', { fileNames: media }, otherToken)).json as typeof plan
    const r = await jsonCall('import', {
      examId: p2.examId,
      title: '[WEB] De cua GV khac',
      groups: fx.groups,
      questions: fx.questions,
      mediaPaths: Object.fromEntries(media.map((n) => [n, `${p2.examId}/${n}`])),
      durations: fakeDurations(media),
    }, otherToken)
    check(r.json?.ok === true, 'GV thứ hai cũng nhập được')
    createdExams.push(p2.examId)
    const { data: exam } = await admin.from('exams').select('created_by').eq('id', p2.examId).single()
    check(exam?.created_by === otherId, 'đề thuộc GV thứ hai', String(exam?.created_by))
  }

  console.log('\n══ ẩn sau khi nhập ══')
  {
    const hiddenPlan = (await jsonCall('upload', { fileNames: media }, token)).json as typeof plan
    const body = {
      examId: hiddenPlan.examId,
      title: '[WEB] De an',
      groups: fx.groups,
      questions: fx.questions,
      mediaPaths: Object.fromEntries(media.map((n) => [n, `${hiddenPlan.examId}/${n}`])),
      durations: fakeDurations(media),
    }
    const bad = await jsonCall('import', { ...body, isDisabled: 'true' }, token)
    check(bad.status === 400, 'isDisabled không phải boolean → 400', String(bad.status))
    const r = await jsonCall('import', { ...body, isDisabled: true }, token)
    check(r.json?.ok === true && r.json?.isDisabled === true, 'response xác nhận đề đã ẩn', r.text.slice(0, 120))
    createdExams.push(hiddenPlan.examId)
    const { data: exam } = await admin.from('exams').select('is_disabled').eq('id', hiddenPlan.examId).single()
    check(exam?.is_disabled === true, 'đề ẩn ngay từ lúc ghi, học viên không thấy', String(exam?.is_disabled))
  }

  console.log('\n══ duration không hợp lệ ══')
  {
    const p3 = (await jsonCall('upload', { fileNames: media }, token)).json as typeof plan
    const r = await jsonCall('import', {
      examId: p3.examId,
      title: '[WEB] De duration sai',
      groups: fx.groups,
      questions: fx.questions,
      mediaPaths: Object.fromEntries(media.map((n) => [n, `${p3.examId}/${n}`])),
      durations: Object.fromEntries(media.filter((n) => n.endsWith('.mp3')).map((n) => [n, 0])),
    }, token)
    check(r.status === 400, 'duration = 0 → 400', String(r.status))
    check(/độ dài audio không hợp lệ/i.test(String(r.json?.message)), 'nói rõ lý do',
      String(r.json?.message).slice(0, 90))
    const { count } = await admin
      .from('exams').select('*', { count: 'exact', head: true }).eq('id', p3.examId)
    check(count === 0, 'KHÔNG ghi đề nào', String(count))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  for (const id of createdExams) {
    const files = await storage.listKeys(`${id}/`)
    if (files.length) await storage.deleteObjects(files)
    await admin.from('exams').delete().eq('id', id)
  }
  await admin.from('exams').delete().like('title', '[WEB]%')
}

process.exit(h.summary('import-exam qua web đúng'))
