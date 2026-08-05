/**
 * Kiểm nhánh Listening: `start-attempt` trước khi bấm → `start-listening` → nội dung.
 *
 * Bốn thứ file này bảo vệ:
 *   1. Chưa bấm "Bắt đầu" → KHÔNG có câu hỏi nào về client, và đồng hồ CHƯA chạy
 *   2. Đang thi Listening → KHÔNG lộ Part 5–7 (quyết định H1)
 *   3. Bấm Bắt đầu 2 lần → mốc không dời (reload không xin được thêm 45 phút)
 *   4. Signed URL audio tải được thật, và không lộ đáp án/transcript
 *
 * Vì sao cần fixture riêng: `supabase/seed.sql` là đề Reading-only nên không chạm
 * được nhánh này — mà đây là nhánh dễ vỡ nhất (signed URL, offset, lọc theo phase).
 *
 * Chạy: npm run verify:listening-payload
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { postFunction } from './lib/exam-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const fn = (name: string) => `${env.apiUrl}/functions/v1/${name}`

/**
 * Dọn theo NGĂN XẾP trong `finally` — finding M12.
 *
 * Suite này tạo file trong bucket, một đề, một học sinh và một attempt TRƯỚC khi
 * phép thử đầu tiên chạy. Bản trước dọn ở cuối file, nên một assertion fail giữa
 * đường (hoặc Edge Function 503) để lại cả đống — và file mp3 trong bucket không
 * còn gì trỏ tới nó.
 */
const cleanups: Array<() => PromiseLike<unknown>> = []

try {
  // ── Dựng đề có audio: 1 câu Part 2 + 1 câu Part 5 ───────────────────────────
  // Có câu Part 5 để CHỨNG MINH nó bị lọc khỏi payload lúc đang nghe (H1).
  const work = join(tmpdir(), `examinate-listening-${process.pid}`)
  cleanups.push(async () => rmSync(work, { recursive: true, force: true }))
  const mp3 = join(work, 'part2.mp3')
  execFileSync('mkdir', ['-p', work])
  const AUDIO_SECONDS = 9
  execFileSync('ffmpeg', [
    '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono',
    '-t', String(AUDIO_SECONDS), '-c:a', 'libmp3lame', '-b:a', '64k', mp3,
  ])

  const examId = crypto.randomUUID()
  const objectPath = `${examId}/part2.mp3`
  const { error: upErr } = await admin.storage
    .from('exam-media')
    .upload(objectPath, readFileSync(mp3), { contentType: 'audio/mpeg', upsert: true })
  if (upErr) throw new Error(`Upload thất bại: ${upErr.message}`)
  cleanups.push(() => admin.storage.from('exam-media').remove([objectPath]))

  /**
   * Ảnh trên group Listening VÀ group Reading.
   *
   * Ảnh được phép ở MỌI part (bài học 4.67) — Part 3/4 có câu graphic, Part 6/7 crop
   * cả đoạn đọc. Cho phép nhập mà payload không mang `image_path` thì GV nhập xong
   * ảnh không bao giờ hiện, và không có gì báo.
   */
  const imgPath = `${examId}/graphic.png`
  const { error: imgErr } = await admin.storage
    .from('exam-media')
    .upload(imgPath, new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
      contentType: 'image/png',
      upsert: true,
    })
  if (imgErr) throw new Error(`Upload ảnh thất bại: ${imgErr.message}`)
  cleanups.push(() => admin.storage.from('exam-media').remove([imgPath]))

  const { data: teacher } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 })
  const teacherId = teacher.users[0]?.id
  if (!teacherId) throw new Error('Không có tài khoản GV nào — chạy npm run db:reset')

  const { error: rpcErr } = await admin.rpc('import_exam', {
    payload: {
      exam_id: examId,
      created_by: teacherId,
      title: '[LISTENING-TEST] Part 2 + Part 5',
      duration_listening: 2700,
      duration_reading: 4500,
      // Audio nằm TRÊN group Listening (migration `20260731160000`) — một file mỗi group.
      groups: [
        {
          group_key: 'G1', part: 2, order_index: 0, image_url: imgPath, passages: [],
          transcript: 'TRANSCRIPT BÍ MẬT',
          audio_url: objectPath, audio_duration_seconds: AUDIO_SECONDS,
        },
        {
          group_key: 'G2', part: 5, order_index: 0, image_url: imgPath, passages: [],
          transcript: null, audio_url: null, audio_duration_seconds: null,
        },
      ],
      questions: [
        {
          group_key: 'G1', question_no: 7, part: 2,
          question_text: 'Mark your answer on your answer sheet.',
          option_a: null, option_b: null, option_c: null, option_d: null,
          correct_answer: 'C', explanation: 'GIẢI THÍCH BÍ MẬT LISTENING',
        },
        {
          group_key: 'G2', question_no: 101, part: 5,
          question_text: 'CÂU READING KHÔNG ĐƯỢC LỘ SỚM.',
          option_a: 'a', option_b: 'b', option_c: 'c', option_d: 'd',
          correct_answer: 'B', explanation: null,
        },
      ],
    },
  })
  if (rpcErr) throw new Error(`import_exam thất bại: ${rpcErr.message}`)
  await admin.from('exams').update({ is_published: true }).eq('id', examId)
cleanups.push(() => admin.from('exams').delete().eq('id', examId))

  const { data: student } = await admin.from('students')
    .insert({ full_name: 'HS listening test', created_by: teacherId }).select('id').single()
  const token = crypto.randomUUID()
  await admin.from('exam_attempts').insert({
    exam_id: examId,
    student_id: student!.id,
    token,
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  })
  // Thứ tự đăng ký NGƯỢC với thứ tự dọn (ngăn xếp): học sinh đăng ký trước để nó
  // được xoá SAU attempt — `exam_attempts.student_id` là `on delete restrict`.
  cleanups.push(() => admin.from('students').delete().eq('id', student!.id))
  cleanups.push(() => admin.from('exam_attempts').delete().eq('token', token))

  const readStamp = async () => {
    const { data } = await admin.from('exam_attempts')
      .select('listening_started_at, status').eq('token', token).single()
    return data
  }

  // ── CHƯA bấm Bắt đầu: không có đề, đồng hồ chưa chạy ────────────────────────
  console.log('\n══ mở link, chưa bấm Bắt đầu ══')
  const before = await postFunction(fn('start-attempt'), { token })
  {
    check(before.status === 200, 'HTTP 200', String(before.status))
    check(before.json?.phase === 'not_started', 'phase = not_started', String(before.json?.phase))

    const stamp = await readStamp()
    check(stamp?.listening_started_at === null, 'listening_started_at VẪN NULL — đồng hồ chưa chạy', String(stamp?.listening_started_at))

    // Audio về sớm để preload được; nó không phải nội dung đề.
    // `audioSegments` do server dựng từ groups CHƯA LỌC, nên nó CÓ ngay ở
    // `not_started` — màn hình Bắt đầu cần nó để preload đoạn đầu (§6).
    const segments = before.json?.audioSegments as unknown[] | undefined
    check(segments?.length === 1, 'CÓ audioSegments để preload dù chưa bắt đầu',
      String(segments?.length))

    // Chưa bấm thì đồng hồ chưa chạy → đọc trước là đọc VÔ THỜI HẠN.
    const qs = before.json?.questions as unknown[] | undefined
    check(qs?.length === 0, 'KHÔNG có câu hỏi nào', `${qs?.length} câu`)
    check((before.json?.groups as unknown[] | undefined)?.length === 0, 'KHÔNG có group nào')
    check(!before.text.includes('Mark your answer'), 'không lộ text câu Part 2')

    // ── Phần mở đầu: có mặt Ở `not_started` để preload, và NGOÀI timeline ──
    //
    // Nhét nó vào `audioSegments` sẽ dịch toàn bộ mốc của `listening-timeline.ts` đi
    // vài phút — mọi phép resume/clamp sai theo mà không có gì báo. Nên phép thử quan
    // trọng nhất ở đây là `audioSegments` KHÔNG dài thêm.
    const intro = before.json?.intro as { volumePath?: unknown; directionsPath?: unknown } | undefined
    check(intro !== undefined, 'payload CÓ khối `intro`')
    check(
      segments?.length === 1,
      'phần mở đầu KHÔNG chui vào audioSegments (timeline giữ nguyên độ dài)',
      `${segments?.length} đoạn`,
    )
    for (const [key, what] of [['volumePath', 'chỉnh âm lượng'], ['directionsPath', 'directions']] as const) {
      const v = intro?.[key]
      check(
        v === null || (typeof v === 'string' && v.startsWith('/')),
        `intro.${key} là path tương đối hoặc null (${what})`,
        String(v).slice(0, 50),
      )
    }
    check(!before.text.includes('CÂU READING'), 'không lộ text câu Reading')
  }

  // ── Bấm Bắt đầu ─────────────────────────────────────────────────────────────
  console.log('\n══ start-listening ══')
  const started = await postFunction(fn('start-listening'), { token })
  {
    check(started.status === 200, 'HTTP 200', String(started.status))
    check(started.json?.phase === 'listening', 'phase = listening', String(started.json?.phase))

    const stamp = await readStamp()
    check(stamp?.listening_started_at !== null, 'ĐÃ đóng dấu listening_started_at')
    check(stamp?.status === 'in_progress', 'status = in_progress', stamp?.status)

    const timing = started.json?.timing as Record<string, unknown> | undefined
    // Phần Nghe dài theo BĂNG, không theo `duration_listening` (§6 — băng hết là
    // section hết). Băng fixture 9s → còn 9s, KHÔNG phải 2700s.
    check(
      timing?.secondsRemaining === AUDIO_SECONDS,
      `còn đúng ${AUDIO_SECONDS}s = độ dài băng (đồng hồ bắt đầu TỪ ĐÂY)`,
      String(timing?.secondsRemaining),
    )
    // ĐỐI CHỨNG: neo vào `duration_listening` thì học sinh bị giữ thêm 44 phút ở màn
    // hình trống — đó là bug đã gặp thật khi kiểm trên browser.
    check(
      timing?.secondsRemaining !== 2700,
      'ĐỐI CHỨNG: KHÔNG dùng duration_listening (2700s) cho đề băng ngắn',
      String(timing?.secondsRemaining),
    )
    check(timing?.listeningOffsetSeconds === 0, 'offset = 0 lúc vừa bắt đầu', String(timing?.listeningOffsetSeconds))
    check(timing?.stallCreditSeconds === 0, 'stallCreditSeconds = 0 (client cần để tự chỉnh offset)', String(timing?.stallCreditSeconds))
    check(typeof timing?.serverNow === 'string', 'có serverNow để client hiệu chỉnh lệch giờ máy')

    // Ảnh trên group LISTENING phải tới được học sinh: Part 3/4 có câu graphic.
    const lg = (started.json?.groups as { part: number; image_path: string | null }[] | undefined) ?? []
    const listeningGroup = lg.find((g) => g.part === 2)
    check(
      typeof listeningGroup?.image_path === 'string' && listeningGroup.image_path.length > 0,
      'group LISTENING mang image_path (ảnh graphic tới được học sinh)',
      String(listeningGroup?.image_path).slice(0, 45),
    )
    check(
      !String(listeningGroup?.image_path).startsWith('http'),
      'và là đường dẫn TƯƠNG ĐỐI, không phải URL đầy đủ',
      String(listeningGroup?.image_path).slice(0, 30),
    )
  }

  // ── H1: đang nghe thì KHÔNG được thấy Reading ───────────────────────────────
  console.log('\n══ lọc theo phase (H1) ══')
  {
    const qs = (started.json?.questions ?? []) as { question_no: number; part: number }[]
    check(qs.length === 1, 'chỉ 1 câu — Part 5 đã bị lọc', `${qs.length} câu`)
    check(qs[0]?.part === 2, 'ĐỐI CHỨNG: câu về được là Part 2', String(qs[0]?.part))
    check(!qs.some((q) => q.part >= 5), 'KHÔNG có câu part >= 5')
    check(!started.text.includes('CÂU READING KHÔNG ĐƯỢC LỘ SỚM'), 'KHÔNG lộ nội dung câu Reading')
  }

  // ── Đóng dấu MỘT LẦN ────────────────────────────────────────────────────────
  console.log('\n══ bấm Bắt đầu lần hai ══')
  {
    const first = (await readStamp())?.listening_started_at
    await new Promise((r) => setTimeout(r, 1100))
    const again = await postFunction(fn('start-listening'), { token })
    check(again.status === 200, 'lần 2 vẫn 200', String(again.status))
    const second = (await readStamp())?.listening_started_at
    check(first === second, 'mốc KHÔNG dời (reload không xin được thêm 45 phút)', `${first} vs ${second}`)
  }

  // ── Signed URL phải tải được thật ───────────────────────────────────────────
  console.log('\n══ signed path ══')
  {
    const path = (started.json?.audioSegments as { path?: string }[] | undefined)?.[0]?.path
    check(typeof path === 'string' && path.startsWith('/'), 'là đường dẫn TƯƠNG ĐỐI', path?.slice(0, 40))
    check(!(path ?? '').includes('kong'), 'KHÔNG chứa hostname nội bộ "kong"')
    if (path) {
      const res = await fetch(`${env.apiUrl}${path}`)
      check(res.status === 200, 'tải được audio, KHÔNG cần apikey', String(res.status))
      check((await res.arrayBuffer()).byteLength > 1000, 'nhận đủ bytes audio')
    }
    const dur = (started.json?.audioSegments as { durationSeconds?: number }[] | undefined)?.[0]
      ?.durationSeconds
    check(dur === AUDIO_SECONDS, `durationSeconds = ${AUDIO_SECONDS} (cần để tính đang ở part nào)`, String(dur))
  }

  // ── Bí mật ──────────────────────────────────────────────────────────────────
  console.log('\n══ Part 2 và bí mật ══')
  {
    const qs = (started.json?.questions ?? []) as { option_d: string | null }[]
    check(qs[0]?.option_d === null, 'Part 2: option_d = null', String(qs[0]?.option_d))
    for (const key of ['correct_answer', 'explanation', 'transcript']) {
      const n = (started.text.match(new RegExp(`"${key}"`, 'g')) ?? []).length
      check(n === 0, `KHÔNG có khoá "${key}"`, `${n} lần`)
    }
    check(!started.text.includes('GIẢI THÍCH BÍ MẬT'), 'KHÔNG có nội dung explanation')
    check(!started.text.includes('TRANSCRIPT BÍ MẬT'), 'KHÔNG có nội dung transcript')
    check(started.text.includes('Mark your answer'), 'ĐỐI CHỨNG: payload CÓ nội dung Part 2')
  }

  /**
   * MỘT FILE MEDIA THIẾU KHÔNG ĐƯỢC LÀM SẬP CẢ ĐỀ.
   *
   * `createSignedUrls` trả `signedUrl: null` cho path không có trong bucket. Bản đầu
   * đưa thẳng vào `toRelativePath` → `null.startsWith` → `start-attempt` HTTP 500
   * `server_error`. Nghĩa là một lần upload lỗi trong 65 file là cả đề không mở được,
   * và học sinh chỉ thấy "server_error".
   */
  console.log('\n══ file media thiếu trong bucket ══')
  {
    const { data: g } = await admin
      .from('question_groups')
      .select('id, audio_url')
      .eq('exam_id', examId)
      .not('audio_url', 'is', null)
      .limit(1)
      .single()
    const original = g?.audio_url as string

    await admin
      .from('question_groups')
      .update({ audio_url: `${examId}/khong-ton-tai-trong-bucket.mp3` })
      .eq('id', g?.id as string)

    const r = await postFunction(fn('start-attempt'), { token })
    check(r.status === 200, 'VẪN mở được đề → 200, không phải 500', String(r.status))
    check(r.json?.phase !== undefined, 'và trả về payload thật', String(r.json?.phase))

    await admin.from('question_groups').update({ audio_url: original }).eq('id', g?.id as string)
    const back = await postFunction(fn('start-attempt'), { token })
    check(back.status === 200, 'ĐỐI CHỨNG: trả path đúng thì vẫn 200', String(back.status))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

} finally {
  for (const undo of cleanups.reverse()) {
    try {
      const result = (await undo()) as { error?: { message: string } | null }
      if (result?.error) console.warn(`  ⚠ dọn thất bại: ${result.error.message}`)
    } catch (err) {
      console.warn(`  ⚠ dọn thất bại: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

process.exit(h.summary('nhánh Listening đúng'))
