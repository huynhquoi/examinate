/**
 * Test `dictation-start` — cổng đọc THỨ BA cho transcript Listening Part 1-4 (luyện nghe
 * điền từ, phase 02). CLAUDE.md NEVER #1 · phase 02.
 *
 * Ba việc phải soi kỹ, cùng lý do đã ghi ở `verify-practice-functions.ts`:
 *
 *   1. Đối chứng DƯƠNG bắt buộc: payload phải chứa ĐÚNG chuỗi transcript của
 *      fixture — test xanh trên payload rỗng là bẫy có tiền lệ trong repo
 *      (`verify-no-answer-leak.ts` ghi lại đúng bẫy này).
 *   2. Đối chứng ÂM: không chỉ `correct_answer`, còn `question_text`/`option_d`/
 *      `answer_key` — ai đó nối bảng `questions` vào hàm này là lỗi nặng nhất có
 *      thể xảy ra ở đây (function này được thiết kế để KHÔNG BAO GIỜ đọc bảng đó).
 *   3. `is_disabled = true` VÀ `examId` không tồn tại phải trả CÙNG một 403,
 *      giống hệt từng byte — không cho người dò `examId` biết họ đang dò đúng hướng.
 *
 * Chạy: npm run verify:dictation-fn (cần Supabase local đang chạy)
 */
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

/** Bọc `postFunction` để `json` mang kiểu cụ thể — cùng khuôn `verify-practice-functions.ts`. */
async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

// `postFunction` KHÔNG gửi apikey và KHÔNG gửi Authorization — mọi phép thử dưới
// đây tự nó là bằng chứng `verify_jwt = false` có hiệu lực.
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

// Đề chính: `is_disabled` mặc định `false` (hiện ngay khi tạo, phase 01 Key
// Insight 3) — không cần bật tay. buildExam tự tạo Part 5 (2 câu, transcript
// NULL — không phải Listening nên KHÔNG BAO GIỜ được xuất hiện) + Part 2 (1 câu,
// transcript NULL — dùng riêng để kiểm "group Part 2 không có transcript thì
// không xuất hiện", KHÁC với group Part 2 CÓ transcript được tạo thêm bên dưới).
const exam = await buildExam(admin, teacherId, '[DICTATION-TEST] Đề luyện nghe', 2)

// `addAudioPart` chèn group ở order_index CỐ ĐỊNH `900 + part`, không set
// transcript và không trả lại hàng vừa insert (Red Team #15) — 3 bước bắt buộc:
// (1) tạo group bằng addAudioPart, (2) query lại lọc CẢ exam_id LẪN part/order_index
// (không chỉ part — script khác chạy song song dựng cùng part sẽ bị update nhầm
// nếu thiếu exam_id), (3) update transcript đúng hàng vừa tìm.
// Cả BỐN part Listening (1-4) — DICTATION_PARTS mở rộng từ [3,4] sau khi phát hiện
// thật (ảnh chụp học sinh dùng thử) rằng Part 1/2 vẫn nên đục lỗ được.
await addAudioPart(admin, exam.examId, 1, 8)
await addAudioPart(admin, exam.examId, 2, 12)
await addAudioPart(admin, exam.examId, 3, 41)
await addAudioPart(admin, exam.examId, 4, 55)

// `addAudioPart` chỉ ghi `audio_url` trên DB — nó KHÔNG upload file thật lên bucket
// (đúng comment ở `grading-fixtures.ts`: `grade_attempt` không đụng Storage nên
// không cần). Ở ĐÂY thì cần: `signMediaPaths` chỉ trả path TƯƠNG ĐỐI cho file THẬT
// SỰ tồn tại trong bucket — thiếu file thì `audioPath` hợp lệ nhưng là `null` (đã
// có test riêng cho ca đó ở `verify-listening-payload.ts`). Upload byte rác đủ để
// `createSignedUrls` coi là tồn tại; nội dung không cần đúng audio thật vì
// `dictation-start` không đọc nội dung file, chỉ ký path.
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

// Ảnh CHỈ gắn cho group Part 1 (mô tả bức ảnh) — Part 2/3/4 KHÔNG có ảnh, dùng
// làm đối chứng ÂM `imagePath === null` cho những group đó.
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

// Đối chứng ÂM về group: một group Part 3 KHÁC, transcript NULL — PHẢI không xuất
// hiện trong payload. `addAudioPart` không tái dùng được cho part 3 lần hai (unique
// (exam_id, part, order_index) đã chiếm ở 903) nên chèn tay, order_index khác hẳn.
const { error: nullTranscriptError } = await admin
  .from('question_groups')
  .insert({ exam_id: exam.examId, part: 3, order_index: 950 })
if (nullTranscriptError) {
  throw new Error(`chèn group transcript NULL thất bại: ${nullTranscriptError.message}`)
}

// Đề đã ẩn — GV bật `is_disabled` tay, khác mặc định.
const closedExam = await buildExam(admin, teacherId, '[DICTATION-TEST] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

// Đề đang hiện (mặc định) nhưng KHÔNG có group Listening nào CÓ transcript (chỉ
// Part 5 + Part 2 mặc định của buildExam, cả hai transcript NULL) — nhánh
// "groups: [] hợp lệ, không phải lỗi".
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
    // Part 2 CÓ transcript (group vừa tạo, order_index 902) phải xuất hiện; group
    // Part 2 MẶC ĐỊNH của `buildExam` (transcript NULL, order_index 0) và Part 5
    // (không phải Listening, không bao giờ thuộc DICTATION_PARTS) thì KHÔNG.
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

    // Đối chứng DƯƠNG — payload KHÔNG trả `transcript` thô (phase 04), và `markedText`
    // lúc làm bài đã CHE từ (`[từ]` → `[]`): phải khớp ĐÚNG bản server tự tính rồi
    // che — test xanh trên payload rỗng là bẫy đã có tiền lệ, nên kiểm cả số ô > 0.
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
    // KI3 (phase-04.md): cùng groupId → cùng markedText qua HAI lần gọi khác nhau.
    {
      const r2 = await dictationStart({ identityToken: token, examId: exam.examId })
      const g1 = groups.find((x) => x.part === 1)
      const g2 = (r2.json?.groups ?? []).find((x) => x.part === 1)
      check(
        g1 !== undefined && g2 !== undefined && g1.markedText === g2.markedText,
        'cùng group → cùng markedText qua 2 lần gọi dictation-start (tự đục CỐ ĐỊNH, không random mỗi lần mở)',
      )
    }

    // audioPath TƯƠNG ĐỐI, không phải URL nội bộ Docker (`http://kong:8000/...`).
    check(
      groups.every((g) => typeof g.audioPath === 'string' && g.audioPath.startsWith('/')),
      'audioPath là đường dẫn TƯƠNG ĐỐI bắt đầu bằng "/"',
      JSON.stringify(groups.map((g) => g.audioPath)),
    )

    // imagePath: CHỈ group Part 1 có ảnh; Part 2/3/4 phải là `null`.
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

    // Lối ra bí mật — grep cả khoá của `questions` lẫn khoá không tồn tại trong
    // payload này, đề phòng ai đó "cải thiện" bằng cách nối thêm bảng đó.
    // `transcript`/`dictation_template`: phase 04 đổi hợp đồng — chỉ `markedText`
    // đã đục lỗ được trả, KHÔNG còn transcript thô hay mẫu GV gõ tay nguyên văn.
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

    // Dọn lại — các phép thử sau không phụ thuộc nhánh này.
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

    // Định danh chạy TRƯỚC khi đọc đề: token rác trên một examId CHƯA BẬT luyện
    // tập vẫn phải trả CÙNG 403 invalid_identity — không lộ "examId đó có hợp lệ
    // hay không" cho người không có token thật.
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
