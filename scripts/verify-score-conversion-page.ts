/**
 * Test Edge Function `score-conversion` — trang GV xem/sửa bảng quy đổi.
 *
 * Sáu thứ file này bảo vệ:
 *   1. KHÔNG có JWT → không đọc, không ghi (bảng deny-all với anon/authenticated)
 *   2. `read` trả đủ 202 dòng, và trả ĐÚNG số đang nằm trong DB
 *   3. `save` chạy ĐÚNG validator mà importer CSV chạy — bảng hỏng thì KHÔNG ghi gì
 *   4. Sửa một ô → điểm ĐÃ CHẤM của học sinh được quy đổi lại theo bảng mới
 *   5. Chỉ động vào attempt đã `submitted`; attempt đang thi dở không bị đụng
 *   6. Đề Reading-only giữ `scaled_listening`/`total_score` NULL sau khi chấm lại
 *
 * Chạy: npm run verify:score-conversion-page
 */
import { createClient } from '@supabase/supabase-js'
import {
  buildAttempt,
  buildExam,
  cleanupAttempt,
  cleanupExam,
  getTeacherId,
} from './lib/exam-fixtures.ts'
import {
  cleanupScoreConversion,
  putAnswerAt,
  readAttemptScore,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import type { ScoreRow } from '../src/lib/validate-score-conversion.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/score-conversion`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

async function signIn(email: string, password: string): Promise<string> {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) throw new Error(`đăng nhập ${email}: ${error?.message}`)
  return data.session.access_token
}

type ReadJson = { rows?: ScoreRow[]; issues?: string[] }
type SaveJson = { ok?: boolean; saved?: number; regraded?: number; issues?: string[]; message?: string }

async function call(action: string, token: string | null, body?: unknown) {
  const res = await fetch(`${FN}?action=${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.anonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  })
  const json = (await res.json().catch(() => null)) as SaveJson | ReadJson | null
  return { status: res.status, json }
}

/** Bảng hợp lệ: phi tuyến (qua được phép kiểm NEVER #9), neo đúng hai đầu. */
function validTable(bump = 0): ScoreRow[] {
  const rows: ScoreRow[] = []
  for (const section of ['listening', 'reading'] as const) {
    for (let raw = 0; raw <= 100; raw++) {
      const base = 5 + Math.round(490 * Math.pow(raw / 100, 1.3))
      const scaled = raw === 0 ? 5 : raw === 100 ? 495 : Math.min(494, base + bump)
      rows.push({ section, raw_correct: raw, scaled })
    }
  }
  return rows
}

const teacherId = await getTeacherId(admin)
const token = await signIn('gv@examinate.local', 'examinate-dev')
const scoresBefore = await snapshotScoreConversion(admin)

/**
 * Vân tay điểm của các bài ĐANG CÓ trong DB, chụp TRƯỚC khi test đụng vào gì.
 *
 * `action=save` chạy `remap_scaled_scores()` — nó ánh xạ lại điểm MỌI attempt đã nộp,
 * kể cả bài thật không liên quan. Suite phải trả lại đúng như cũ, và đây là cách chứng
 * minh nó có làm.
 */
const scoreFingerprint = async (): Promise<string> => {
  const { data } = await admin
    .from('exam_attempts')
    .select('id, scaled_listening, scaled_reading, total_score')
    .eq('status', 'submitted')
    .order('id')
  return JSON.stringify(data ?? [])
}
const attemptScoresBefore = await scoreFingerprint()

try {
  // ── 1. Không có JWT ────────────────────────────────────────────────────────
  console.log('\n══ không có JWT ══')
  {
    const r = await call('read', null)
    check(r.status === 401, 'read không token → 401', String(r.status))
    const w = await call('save', null, { rows: validTable() })
    check(w.status === 401, 'save không token → 401', String(w.status))
    const junk = await call('read', 'rac.rac.rac')
    check(junk.status === 401, 'token rác → 401', String(junk.status))
  }

  // ── 2. read trả đúng thứ trong DB ──────────────────────────────────────────
  console.log('\n══ read ══')
  {
    await cleanupScoreConversion(admin, validTable())
    const r = await call('read', token)
    check(r.status === 200, 'trả 200', String(r.status))
    check((r.json as ReadJson)?.rows?.length === 202, 'đủ 202 dòng', String((r.json as ReadJson)?.rows?.length))
    check((r.json as ReadJson)?.issues?.length === 0, 'bảng hợp lệ → không lỗi', JSON.stringify(r.json?.issues))

    const l50 = ((r.json as ReadJson)?.rows ?? []).find(
      (x: ScoreRow) => x.section === 'listening' && x.raw_correct === 50,
    )
    const want = validTable().find((x) => x.section === 'listening' && x.raw_correct === 50)
    check(l50?.scaled === want?.scaled, 'trả ĐÚNG số đang nằm trong DB', `${l50?.scaled}`)
  }

  // ── 3. save từ chối bảng hỏng, và KHÔNG ghi gì ─────────────────────────────
  console.log('\n══ save: bảng hỏng ══')
  {
    const before = await snapshotScoreConversion(admin)

    const notMonotone = validTable()
    const i = notMonotone.findIndex((x) => x.section === 'reading' && x.raw_correct === 50)
    notMonotone[i] = { ...notMonotone[i], scaled: 5 } // tụt hẳn xuống đáy
    const r1 = await call('save', token, { rows: notMonotone })
    check(r1.status === 400, 'bảng KHÔNG đơn điệu → 400', String(r1.status))
    check(
      (r1.json?.issues ?? []).some((x: string) => x.includes('KHÔNG ĐƠN ĐIỆU')),
      'nói rõ vì sao',
      (r1.json?.issues ?? [])[0] ?? '',
    )

    const linear = validTable().map((x) => ({
      ...x,
      scaled: x.raw_correct === 0 ? 5 : x.raw_correct * 5,
    }))
    const r2 = await call('save', token, { rows: linear })
    check(r2.status === 400, 'bảng TUYẾN TÍNH raw×5 → 400 (NEVER #9)', String(r2.status))

    const short = validTable().slice(0, 100)
    const r3 = await call('save', token, { rows: short })
    check(r3.status === 400, 'thiếu dòng → 400', String(r3.status))

    const after = await snapshotScoreConversion(admin)
    check(
      JSON.stringify(before) === JSON.stringify(after),
      'ba lần từ chối → bảng trong DB KHÔNG đổi một ô nào',
      `${after.length} dòng`,
    )
  }

  // ── 4 + 5. Sửa bảng → chấm lại điểm đã chấm ────────────────────────────────
  console.log('\n══ sửa bảng thì chấm lại ══')
  {
    const exam = await buildExam(admin, teacherId, '[SCORE-TEST] Đề chấm lại', 5)
    // Đề Reading-only (không có audio) — dùng luôn để kiểm điều 6.
    const done = await buildAttempt(admin, teacherId, exam.examId, 60)
    const dangThi = await buildAttempt(admin, teacherId, exam.examId, 60)

    await putAnswerAt(admin, done.attemptId, exam.byNo.get(101)!, exam.answerByNo.get(101)!, new Date())
    await admin.rpc('grade_attempt', { p_attempt_id: done.attemptId })

    const s0 = await readAttemptScore(admin, done.attemptId)
    const base = validTable().find((x) => x.section === 'reading' && x.raw_correct === 1)!.scaled
    check(s0?.status === 'submitted', 'đã chấm lần đầu', s0?.status)
    check(s0?.scaled_reading === base, `điểm theo bảng CŨ = ${base}`, String(s0?.scaled_reading))
    check(s0?.scaled_listening === null, 'đề Reading-only → scaled_listening NULL', String(s0?.scaled_listening))
    check(s0?.total_score === null, 'đề Reading-only → total_score NULL', String(s0?.total_score))

    // Đẩy TOÀN bảng lên 3 điểm ở khoảng giữa, giữ nguyên hai đầu neo.
    const r = await call('save', token, { rows: validTable(3) })
    check(r.status === 200, 'lưu bảng mới → 200', String(r.status))
    check((r.json as SaveJson)?.saved === 202, 'ghi 202 dòng', String((r.json as SaveJson)?.saved))
    check(((r.json as SaveJson)?.regraded ?? 0) >= 1, 'BÁO đã chấm lại ≥ 1 bài', String((r.json as SaveJson)?.regraded))

    const s1 = await readAttemptScore(admin, done.attemptId)
    check(s1?.scaled_reading === base + 3, `điểm ĐÃ ĐỔI theo bảng mới = ${base + 3}`, String(s1?.scaled_reading))
    check(s1?.raw_reading === s0?.raw_reading, 'ĐỐI CHỨNG: số câu đúng KHÔNG đổi', String(s1?.raw_reading))
    check(s1?.submitted_at === s0?.submitted_at, 'ĐỐI CHỨNG: mốc nộp KHÔNG bị dời', String(s1?.submitted_at))
    check(s1?.scaled_listening === null, 'vẫn giữ scaled_listening NULL', String(s1?.scaled_listening))
    check(s1?.total_score === null, 'vẫn giữ total_score NULL', String(s1?.total_score))

    const d = await readAttemptScore(admin, dangThi.attemptId)
    check(d?.status === 'in_progress', 'attempt đang thi dở KHÔNG bị đụng', d?.status)
    check(d?.scaled_reading === null, 'và vẫn chưa có điểm', String(d?.scaled_reading))

    await cleanupAttempt(admin, done)
    await cleanupAttempt(admin, dangThi)
    await cleanupExam(admin, exam.examId)
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  /**
   * TRẢ LẠI BẢNG LÀ CHƯA ĐỦ — phải CHẤM LẠI.
   *
   * `action=save` chạy `remap_scaled_scores()`, và hàm đó ánh xạ lại điểm của MỌI
   * attempt đã nộp trong DB — kể cả bài thật không liên quan gì tới test. Suite bản đầu
   * chỉ trả lại bảng, nên bài thật giữ điểm tính theo bảng GIẢ: `fakeScaled + 3`.
   *
   * Đã xảy ra thật: một bài 24 câu nghe / 7 câu đọc hiện 85/23 thay vì 130/30, và không
   * có gì báo — điểm vẫn nằm trong dải hợp lệ.
   *
   * Bài học: test gây tác dụng phụ TOÀN CỤC thì phải hoàn tác tác dụng phụ, không chỉ
   * hoàn tác đầu vào.
   */
  const { error: remapErr } = await admin.rpc('remap_scaled_scores')
  if (remapErr) {
    console.error(
      `\n✗ KHÔNG chấm lại được sau khi trả bảng: ${remapErr.message}\n` +
        '  Điểm các bài đã nộp có thể còn theo bảng GIẢ. Chạy tay:\n' +
        "  psql \"$SUPABASE_DB_URL\" -c 'select remap_scaled_scores();'\n",
    )
  }
}

/**
 * ĐIỂM BÀI THẬT PHẢI Y NGUYÊN.
 *
 * Chạy SAU `finally` để `remap_scaled_scores()` ở đó đã xong. Không có phép thử này thì
 * ai bỏ bước chấm lại sẽ để bài thật mang điểm theo bảng GIẢ, và không gì báo — điểm
 * vẫn nằm trong dải hợp lệ. Đã xảy ra thật: 24 câu nghe hiện 85 thay vì 130.
 */
console.log('\n══ điểm bài thật không bị đụng ══')
{
  const after = await scoreFingerprint()
  h.want(
    after === attemptScoresBefore,
    'điểm mọi bài đã nộp Y NGUYÊN như trước khi chạy suite',
    after === attemptScoresBefore ? '' : 'ĐÃ BỊ ĐỔI — thiếu remap sau khi trả bảng?',
  )
}

process.exit(h.summary('score-conversion: xem và sửa bảng quy đổi đúng'))
