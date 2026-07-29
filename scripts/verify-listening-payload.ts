/**
 * Kiểm đường Listening của `start-attempt`: signed URL audio + Part 2 ba đáp án.
 *
 * Vì sao cần riêng: `supabase/seed.sql` là đề Reading-only, nên
 * `verify-no-answer-leak.ts` không chạm được nhánh Listening — mà đó là nhánh dễ
 * vỡ nhất (signed URL, offset audio, TTL).
 *
 * Script tự dựng một đề tối thiểu CÓ audio, kiểm, rồi dọn sạch.
 *
 * Chạy: npm run verify:listening-payload
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/start-attempt`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

let failed = 0
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failed++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

// ── Dựng đề tối thiểu có audio ──────────────────────────────────────────────
const work = join(tmpdir(), `examinate-listening-${process.pid}`)
const mp3 = join(work, 'part2.mp3')
execFileSync('mkdir', ['-p', work])
// 9 giây audio thật — ffprobe phải đọc ra đúng con số này.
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

const { data: teacher } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 })
const teacherId = teacher.users[0]?.id
if (!teacherId) throw new Error('Không có tài khoản GV nào — chạy npm run db:reset')

// Part 2: 3 đáp án, opt_d PHẢI null (§3).
const { error: rpcErr } = await admin.rpc('import_exam', {
  payload: {
    exam_id: examId,
    created_by: teacherId,
    title: '[LISTENING-TEST] Đề 1 câu Part 2',
    duration_listening: 2700,
    duration_reading: 4500,
    audio_parts: [{ part: 2, audio_url: objectPath, duration_seconds: AUDIO_SECONDS }],
    groups: [{ group_key: 'G1', part: 2, order_index: 0, image_url: null, passages: [], transcript: 'TRANSCRIPT BÍ MẬT' }],
    questions: [{
      group_key: 'G1', question_no: 7, part: 2,
      question_text: 'Mark your answer on your answer sheet.',
      option_a: null, option_b: null, option_c: null, option_d: null,
      correct_answer: 'C', explanation: 'GIẢI THÍCH BÍ MẬT LISTENING',
    }],
  },
})
if (rpcErr) throw new Error(`import_exam thất bại: ${rpcErr.message}`)
await admin.from('exams').update({ is_published: true }).eq('id', examId)

const { data: student } = await admin.from('students')
  .insert({ full_name: 'HS listening test', created_by: teacherId }).select('id').single()
const token = crypto.randomUUID()
await admin.from('exam_attempts').insert({
  exam_id: examId,
  student_id: student!.id,
  token,
  expires_at: new Date(Date.now() + 86_400_000).toISOString(),
})

// ── Gọi function ────────────────────────────────────────────────────────────
const res = await fetch(FN, {
  method: 'POST',
  headers: { apikey: env.publishableKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ token }),
})
const text = await res.text()
const json = JSON.parse(text)

console.log('\n══ nhánh Listening ══')
check(res.status === 200, 'HTTP 200', String(res.status))
check(json.phase === 'listening', 'phase = listening', json.phase)
check(json.audioParts?.length === 1, 'có 1 audio part', String(json.audioParts?.length))
check(json.audioParts?.[0]?.part === 2, 'đúng part 2', String(json.audioParts?.[0]?.part))
check(
  json.audioParts?.[0]?.durationSeconds === AUDIO_SECONDS,
  `durationSeconds = ${AUDIO_SECONDS}`,
  String(json.audioParts?.[0]?.durationSeconds),
)
check(json.timing?.secondsRemaining === 2700, 'Listening còn 2700s', String(json.timing?.secondsRemaining))
check(json.timing?.listeningOffsetSeconds === 0, 'offset = 0 lúc vừa bắt đầu', String(json.timing?.listeningOffsetSeconds))
check(typeof json.timing?.serverNow === 'string', 'có serverNow để client hiệu chỉnh lệch giờ máy')

console.log('\n══ signed path PHẢI tải được thật ══')
{
  const path = json.audioParts?.[0]?.path as string | undefined
  check(typeof path === 'string' && path.startsWith('/'), 'là đường dẫn TƯƠNG ĐỐI', path?.slice(0, 50))
  check(path?.includes('token=') ?? false, 'có query token')
  // Không được chứa hostname nội bộ Docker — bug đã gặp thật.
  check(!(path ?? '').includes('kong'), 'KHÔNG chứa hostname nội bộ "kong"')
  if (path) {
    // Client ghép base URL của chính nó. KHÔNG kèm apikey — signed URL tự đứng được.
    const audioRes = await fetch(`${env.apiUrl}${path}`)
    check(audioRes.status === 200, 'tải được audio, KHÔNG cần apikey', String(audioRes.status))
    const bytes = (await audioRes.arrayBuffer()).byteLength
    check(bytes > 1000, 'nhận đủ bytes audio', `${bytes} bytes`)
  }
}

console.log('\n══ Part 2 và bí mật ══')
check(json.questions?.[0]?.option_d === null, 'Part 2: option_d = null', String(json.questions?.[0]?.option_d))
for (const key of ['correct_answer', 'explanation', 'transcript']) {
  const n = (text.match(new RegExp(`"${key}"`, 'g')) ?? []).length
  check(n === 0, `KHÔNG có khoá "${key}"`, `${n} lần`)
}
check(!text.includes('GIẢI THÍCH BÍ MẬT LISTENING'), 'KHÔNG có nội dung explanation')
check(!text.includes('TRANSCRIPT BÍ MẬT'), 'KHÔNG có nội dung transcript')

// ── Dọn ─────────────────────────────────────────────────────────────────────
await admin.storage.from('exam-media').remove([objectPath])
await admin.from('exam_attempts').delete().eq('token', token)
await admin.from('students').delete().eq('id', student!.id)
await admin.from('exams').delete().eq('id', examId)
rmSync(work, { recursive: true, force: true })

console.log(failed ? `\n✗ ${failed} phép thử FAIL\n` : '\n✓ nhánh Listening đúng\n')
process.exit(failed ? 1 : 0)
