import { createClient } from '@supabase/supabase-js'
import { maskMarkedText, parseMarkedText } from '../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../src/lib/dictation/resolve-dictation-cloze.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { addAudioPart } from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
const DICTATION = `${env.apiUrl}/functions/v1/dictation-start`

type JoinResponse = { identityToken?: string; studentName?: string }
type DictationGroupResponse = {
  id: string
  part: number
  orderIndex: number
  markedText: string
  blankSource: string
  imagePath: string | null
  audioPath: string | null
  audioDurationSeconds: number | null
}
type DictationResponse = { groups?: DictationGroupResponse[]; error?: string; message?: string }

async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const dictationStart = (body: unknown) => typedPost<DictationResponse>(DICTATION, body)

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []

async function mkStudent(fullName: string): Promise<string> {
  const { data, error } = await admin
    .from('students')
    .insert({ full_name: fullName, created_by: teacherId })
    .select('id')
    .single()
  if (error) throw new Error(`tạo học sinh thất bại: ${error.message}`)
  studentIds.push(data!.id)
  return data!.id as string
}

const TRANSCRIPT_PART1 = 'A man is standing near the bus stop with a small suitcase.'
const TRANSCRIPT_PART2 =
  'M-Au  Where is the quarterly report? W-Br  It is on your desk already.'
const TRANSCRIPT_PART3 =
  'M-Au  Chao buoi sang, day la doan hoi thoai Part 3 dung rieng de kiem tra transcript that.'
const TRANSCRIPT_PART4 =
  'W-Br  Day la doan doc thoai Part 4, dung de kiem tra thu tu group theo (part, order_index).'

const exam = await buildExam(admin, teacherId, '[DICTATION-TEST] Đề luyện nghe', 2)

await addAudioPart(admin, exam.examId, 1, 8)
await addAudioPart(admin, exam.examId, 2, 12)
await addAudioPart(admin, exam.examId, 3, 41)
await addAudioPart(admin, exam.examId, 4, 55)

const uploadedAudioPaths = [
  `${exam.examId}/p1-audio.mp3`,
  `${exam.examId}/p2-audio.mp3`,
  `${exam.examId}/p3-audio.mp3`,
  `${exam.examId}/p4-audio.mp3`,
]
for (const path of uploadedAudioPaths) {
  const { error: uploadError } = await admin.storage
    .from('exam-media')
    .upload(path, new Uint8Array([0xff, 0xfb, 0x90, 0x00]), {
      contentType: 'audio/mpeg',
      upsert: true,
    })
  if (uploadError) throw new Error(`upload ${path} thất bại: ${uploadError.message}`)
}

async function setTranscript(part: number, transcript: string): Promise<string> {
  const { data, error } = await admin
    .from('question_groups')
    .select('id')
    .eq('exam_id', exam.examId)
    .eq('part', part)
    .eq('order_index', 900 + part)
    .single()
  if (error || !data) {
    throw new Error(`không tìm thấy group part ${part} vừa tạo: ${error?.message ?? '?'}`)
  }
  const { error: updateError } = await admin
    .from('question_groups')
    .update({ transcript })
    .eq('id', data.id)
  if (updateError) throw new Error(`gắn transcript part ${part} thất bại: ${updateError.message}`)
  return data.id as string
}

const part1GroupId = await setTranscript(1, TRANSCRIPT_PART1)
await setTranscript(2, TRANSCRIPT_PART2)
await setTranscript(3, TRANSCRIPT_PART3)
await setTranscript(4, TRANSCRIPT_PART4)

const uploadedImagePath = `${exam.examId}/p1-photo.jpg`
{
  const { error: uploadError } = await admin.storage
    .from('exam-media')
    .upload(uploadedImagePath, new Uint8Array([0xff, 0xd8, 0xff, 0x00]), {
      contentType: 'image/jpeg',
      upsert: true,
    })
  if (uploadError) throw new Error(`upload ảnh Part 1 thất bại: ${uploadError.message}`)
  const { error: updateError } = await admin
    .from('question_groups')
    .update({ image_url: uploadedImagePath })
    .eq('id', part1GroupId)
  if (updateError) throw new Error(`gắn image_url Part 1 thất bại: ${updateError.message}`)
}

const { error: nullTranscriptError } = await admin
  .from('question_groups')
  .insert({ exam_id: exam.examId, part: 3, order_index: 950 })
if (nullTranscriptError) {
  throw new Error(`chèn group transcript NULL thất bại: ${nullTranscriptError.message}`)
}

const closedExam = await buildExam(admin, teacherId, '[DICTATION-TEST] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

const readingOnlyExam = await buildExam(admin, teacherId, '[DICTATION-TEST] Chỉ Đọc', 2)

async function tableCounts() {
  const [pa, pans] = await Promise.all([
    admin.from('practice_attempts').select('id', { count: 'exact', head: true }),
    admin.from('practice_answers').select('attempt_id', { count: 'exact', head: true }),
  ])
  return { practiceAttempts: pa.count ?? 0, practiceAnswers: pans.count ?? 0 }
}

try {
  await mkStudent('Nguyen Van Dictation')

  console.log('\n══ practice-join: định danh để gọi dictation-start ══')
  let token = ''
  {
    const r = await join({ name: 'Nguyen Van Dictation' })
    check(r.status === 200, 'HTTP 200', String(r.status))
    token = String(r.json?.identityToken ?? '')
    check(token.length > 0, 'có identityToken')
  }

  const countsBefore = await tableCounts()

  console.log('\n══ dictation-start: 200, đối chứng DƯƠNG + ÂM, thứ tự group ══')
  {
    const r = await dictationStart({ identityToken: token, examId: exam.examId })
    check(r.status === 200, 'HTTP 200', String(r.status))

    const groups = r.json?.groups ?? []
    check(groups.length === 4, 'đúng 4 group Part 1-4 có transcript', String(groups.length))
    check(
      groups.every((g) => g.part >= 1 && g.part <= 4),
      'chỉ Part 1-4 (Listening)',
    )
    check(groups.some((g) => g.part === 2), 'group Part 2 CÓ transcript xuất hiện')
    check(!groups.some((g) => g.part === 5), 'group Part 5 (không phải Listening) KHÔNG xuất hiện')
    check(
      !groups.some((g) => g.part === 2 && g.orderIndex === 0),
      'group Part 2 MẶC ĐỊNH (transcript NULL) KHÔNG xuất hiện',
    )
    check(!groups.some((g) => g.orderIndex === 950), 'group transcript NULL KHÔNG xuất hiện')
    check(
      groups[0]?.part === 1 && groups[1]?.part === 2 && groups[2]?.part === 3 && groups[3]?.part === 4,
      'thứ tự tăng dần theo (part, order_index): 1 → 2 → 3 → 4',
      JSON.stringify(groups.map((g) => g.part)),
    )

    for (const [part, transcript] of [
      [1, TRANSCRIPT_PART1], [2, TRANSCRIPT_PART2], [3, TRANSCRIPT_PART3], [4, TRANSCRIPT_PART4],
    ] as const) {
      const g = groups.find((x) => x.part === part)
      const expected =
        g === undefined
          ? null
          : maskMarkedText(resolveMarkedText({ transcript, template: null, groupId: g.id }).markedText)
      check(
        g !== undefined && g.markedText === expected,
        `group Part ${part}: markedText = bản tự đục của server, ĐÃ CHE từ`,
        g?.markedText,
      )
      const blanks = parseMarkedText(g?.markedText ?? '').filter((t) => t.kind === 'blank')
      check(
        blanks.length > 0 && blanks.every((t) => t.kind === 'blank' && t.word === ''),
        `group Part ${part}: có ô, và KHÔNG ô nào lộ từ đáp án`,
        g?.markedText,
      )
      check(g?.blankSource === 'auto', `group Part ${part}: blankSource = auto (chưa GV đánh dấu)`, g?.blankSource)
    }
    {
      const r2 = await dictationStart({ identityToken: token, examId: exam.examId })
      const g1 = groups.find((x) => x.part === 1)
      const g2 = (r2.json?.groups ?? []).find((x) => x.part === 1)
      check(
        g1 !== undefined && g2 !== undefined && g1.markedText === g2.markedText,
        'cùng group → cùng markedText qua 2 lần gọi dictation-start (tự đục CỐ ĐỊNH, không random mỗi lần mở)',
      )
    }

    check(
      groups.every((g) => typeof g.audioPath === 'string' && g.audioPath.startsWith('/')),
      'audioPath là đường dẫn TƯƠNG ĐỐI bắt đầu bằng "/"',
      JSON.stringify(groups.map((g) => g.audioPath)),
    )

    const part1Group = groups.find((g) => g.part === 1)
    check(
      typeof part1Group?.imagePath === 'string' && part1Group.imagePath.startsWith('/'),
      'group Part 1: imagePath là đường dẫn TƯƠNG ĐỐI bắt đầu bằng "/"',
      String(part1Group?.imagePath),
    )
    check(
      groups.filter((g) => g.part !== 1).every((g) => g.imagePath === null),
      'group Part 2/3/4 (không có ảnh): imagePath = null',
      JSON.stringify(groups.filter((g) => g.part !== 1).map((g) => g.imagePath)),
    )
    check(
      groups.every((g) => typeof g.audioDurationSeconds === 'number'),
      'audioDurationSeconds có số',
    )

    for (const key of [
      'correct_answer', 'explanation', 'option_d', 'question_text', 'answer_key',
      'transcript', 'dictation_template',
    ]) {
      check(!new RegExp(`"${key}"`).test(r.text), `dictation-start KHÔNG có khoá "${key}"`)
    }
  }

  console.log('\n══ dictation-start: GV đã đánh dấu dictation_template → blankSource = teacher ══')
  {
    const teacherTemplate = 'A [man] is standing near the bus stop with a small [suitcase].'
    const { error } = await admin
      .from('question_groups')
      .update({ dictation_template: teacherTemplate })
      .eq('id', part1GroupId)
    if (error) throw new Error(`gắn dictation_template thất bại: ${error.message}`)

    const r = await dictationStart({ identityToken: token, examId: exam.examId })
    const g = (r.json?.groups ?? []).find((x) => x.part === 1)
    check(g?.blankSource === 'teacher', 'blankSource = teacher khi GV đã đánh dấu', g?.blankSource)
    check(
      g?.markedText === 'A [] is standing near the bus stop with a small [].',
      'markedText = template của GV (không tự đục nữa), ô ĐÃ CHE — không lộ "man"/"suitcase"',
      g?.markedText,
    )

    await admin.from('question_groups').update({ dictation_template: null }).eq('id', part1GroupId)
  }

  console.log('\n══ dictation-start: đề chỉ Part 5–7 → 200, groups: [] (KHÔNG phải lỗi) ══')
  {
    const r = await dictationStart({ identityToken: token, examId: readingOnlyExam.examId })
    check(r.status === 200, 'HTTP 200, không phải 4xx', String(r.status))
    const groups = r.json?.groups ?? []
    check(Array.isArray(groups) && groups.length === 0, 'groups: []', JSON.stringify(groups))
  }

  console.log('\n══ dictation-start: PRACTICE_CLOSED gộp hai lý do, GIỐNG TỪNG BYTE ══')
  {
    const notFound = await dictationStart({ identityToken: token, examId: crypto.randomUUID() })
    const closed = await dictationStart({ identityToken: token, examId: closedExam.examId })
    check(notFound.status === 403, 'examId không tồn tại → 403', String(notFound.status))
    check(closed.status === 403, 'is_disabled=true → 403', String(closed.status))
    check(notFound.json?.error === 'practice_closed', 'error = practice_closed', String(notFound.json?.error))
    check(notFound.json?.message === 'Đề này không mở luyện tập.', 'message đúng bảng PRACTICE_ERRORS')
    check(notFound.text === closed.text, 'HAI lý do trả response GIỐNG NHAU TỪNG BYTE')
  }

  console.log('\n══ dictation-start: identityToken rác/thiếu → 403 rejectIdentity, KHÔNG lộ oracle ══')
  {
    const junk = await dictationStart({ identityToken: 'khong-phai-uuid', examId: exam.examId })
    check(junk.status === 403, 'token rác → 403', String(junk.status))
    check(junk.json?.error === 'invalid_identity', 'error = invalid_identity', String(junk.json?.error))

    const missing = await dictationStart({ examId: exam.examId })
    check(missing.status === 403, 'thiếu identityToken → 403', String(missing.status))

    const junkOnClosed = await dictationStart({
      identityToken: 'khong-phai-uuid',
      examId: closedExam.examId,
    })
    check(junkOnClosed.text === junk.text, 'token rác trên MỌI examId → CÙNG message (không lộ oracle)')
  }

  console.log('\n══ dictation-start: examId không phải UUID → 400 ══')
  {
    const r = await dictationStart({ identityToken: token, examId: 'khong-phai-uuid' })
    check(r.status === 400, 'HTTP 400', String(r.status))

    const raw = await fetch(DICTATION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'khong phai json',
    })
    check(raw.status === 400, 'body không JSON → 400', String(raw.status))
  }

  console.log('\n══ dictation-start: method/CORS ══')
  {
    const getRes = await fetch(DICTATION, { method: 'GET' })
    check(getRes.status === 405, 'GET → 405', String(getRes.status))

    const optionsRes = await fetch(DICTATION, { method: 'OPTIONS' })
    check(optionsRes.status === 200, 'OPTIONS → 200', String(optionsRes.status))
    check(
      optionsRes.headers.get('access-control-allow-origin') !== null,
      'OPTIONS kèm header CORS',
    )
  }

  console.log('\n══ dictation-start: KHÔNG ghi gì cả (chỉ đọc) ══')
  {
    const countsAfter = await tableCounts()
    check(
      countsAfter.practiceAttempts === countsBefore.practiceAttempts,
      'practice_attempts KHÔNG đổi số hàng',
      `${countsBefore.practiceAttempts} → ${countsAfter.practiceAttempts}`,
    )
    check(
      countsAfter.practiceAnswers === countsBefore.practiceAnswers,
      'practice_answers KHÔNG đổi số hàng',
      `${countsBefore.practiceAnswers} → ${countsAfter.practiceAnswers}`,
    )
  }

  console.log('\n══ log không chứa tên học sinh nào (kiểm qua response) ══')
  {
    const r = await dictationStart({ identityToken: 'khong-phai-uuid', examId: exam.examId })
    check(!r.text.includes('Nguyen Van Dictation'), 'response lỗi KHÔNG chứa tên học sinh')
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await admin.storage.from('exam-media').remove([...uploadedAudioPaths, uploadedImagePath])
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
  await cleanupExam(admin, readingOnlyExam.examId)
}

process.exit(h.summary('dictation-start đúng — chỉ đọc, không lộ correct_answer/explanation'))
