/**
 * Luyện Part N → ĐÚNG `PART_SPEC[N].count` câu, mọi câu thuộc part N — vòng qua
 * CẢ 7 PART, rồi `scope=full` → 200. Phase 06 · CLAUDE.md §8.
 *
 * ─── VÌ SAO TÁCH RIÊNG KHỎI `verify-practice-flow.ts` ──────────────────────────
 *
 * Đây là rủi ro CAO NHẤT của cả kế hoạch "Chế độ luyện tập": luyện một part mà
 * nhận nhầm cả 200 câu (kể cả đáp án) là hỏng nặng nhất có thể xảy ra, và nó chỉ
 * lộ ra ở ĐƯỜNG NỐI giữa `practice_start_attempt`/`grade_practice_attempt` (RPC,
 * lọc theo scope) và `filterToParts` (TS, lọc lại lần hai ở tầng Edge Function).
 * `verify-practice-flow.ts` chỉ kiểm part 5 và part 6 — suite này kiểm ĐỦ 7 part.
 *
 * Phép thử phải ĐẾM số câu, không chỉ grep `correct_answer`: grep sẽ xanh cả khi
 * payload có nguyên 200 câu, vì `correct_answer` là thứ `practice-submit` được
 * PHÉP trả (§8) — đúng bẫy mà một suite grep-only sẽ bỏ lọt.
 *
 * Số câu kỳ vọng lấy từ `PART_SPEC` (`src/lib/toeic-constants.ts`) — KHÔNG gõ tay
 * 6/25/39/30/30/16/54.
 *
 * Chạy: npm run verify:practice-scope
 */
import { createClient } from '@supabase/supabase-js'
import { PART_NUMBERS, PART_SPEC, TOTAL_QUESTIONS } from '../src/lib/toeic-constants.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { buildFullExam, PART7_GROUP_SIZES } from './lib/full-exam-fixture.ts'
import {
  cleanupScoreConversion,
  fakeScaled,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`

type StartQuestion = { id: string; part: number }
type StartGroup = { part: number }
type StartResponse = { practiceAttemptId?: string; questions?: StartQuestion[]; groups?: StartGroup[] }
type SubmitResponse = {
  scope?: string
  parts?: number[] | null
  score?: { rawTotal: number | null; rawCorrect: number | null; total: number | null }
  questions?: { id: string; part: number }[]
}

async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}
const start = (body: unknown) => typedPost<StartResponse>(START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(SUBMIT, body)

/** Không lối ra bí mật nào lọt vào response của `practice-start`. */
function checkNoSecrets(text: string, label: string) {
  for (const key of ['correct_answer', 'explanation', 'transcript', 'answer_key']) {
    check(!new RegExp(`"${key}"`).test(text), `${label}: KHÔNG có khoá "${key}"`)
  }
}

const teacherId = await getTeacherId(admin)
let studentId = ''

const exam = await buildFullExam(admin, teacherId, '[PRACTICE-SCOPE] Đề đủ 200 câu')
await admin.from('exams').update({ is_published: false, practice_enabled: true }).eq('id', exam.examId)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  const { data: student, error: studentError } = await admin
    .from('students')
    .insert({ full_name: 'Practice Scope Tester', created_by: teacherId })
    .select('id')
    .single()
  if (studentError) throw new Error(`tạo học sinh thất bại: ${studentError.message}`)
  studentId = student!.id

  const joinRes = await postFunction(`${env.apiUrl}/functions/v1/practice-join`, {
    name: 'Practice Scope Tester',
  })
  const identityToken = String((joinRes.json as { identityToken?: string } | null)?.identityToken ?? '')
  check(identityToken !== '', 'practice-join trả identityToken')

  // ── Vòng qua CẢ 7 part ──────────────────────────────────────────────────────
  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    console.log(`\n══ Part ${part}: ĐÚNG ${spec.count} câu, không lệch sang part khác ══`)

    const startRes = await start({ identityToken, examId: exam.examId, scope: 'part', parts: [part] })
    check(startRes.status === 200, `part ${part}: practice-start 200`, String(startRes.status))

    const attemptId = String(startRes.json?.practiceAttemptId ?? '')
    check(attemptId !== '', `part ${part}: có practiceAttemptId`)

    const startQuestions = startRes.json?.questions ?? []
    check(
      startQuestions.length === spec.count,
      `part ${part}: practice-start ĐẾM đúng ${spec.count} câu`,
      `${startQuestions.length} câu`,
    )
    check(
      startQuestions.length > 0 && startQuestions.every((q) => q.part === part),
      `part ${part}: mọi câu trả về ở practice-start đều thuộc đúng part`,
    )

    const startGroups = startRes.json?.groups ?? []
    const expectedGroupCount = part === 7 ? PART7_GROUP_SIZES.length : (spec.groups as number)
    check(
      startGroups.length === expectedGroupCount,
      `part ${part}: practice-start ĐẾM đúng ${expectedGroupCount} group`,
      `${startGroups.length} group`,
    )
    check(
      startGroups.length > 0 && startGroups.every((g) => g.part === part),
      `part ${part}: mọi group trả về đều thuộc đúng part`,
    )
    checkNoSecrets(startRes.text, `part ${part} practice-start`)

    // Trả lời ĐÚNG hết mọi câu trong part này.
    const answers: Record<string, string> = {}
    for (let no = spec.from; no <= spec.to; no++) {
      answers[exam.byNo.get(no)!] = exam.answerByNo.get(no)!
    }

    const submitRes = await submit({ identityToken, practiceAttemptId: attemptId, answers })
    check(submitRes.status === 200, `part ${part}: practice-submit 200`, String(submitRes.status))
    check(submitRes.json?.scope === 'part', `part ${part}: scope trả về đúng "part"`)
    check(
      JSON.stringify(submitRes.json?.parts) === JSON.stringify([part]),
      `part ${part}: parts trả về đúng [${part}]`,
      JSON.stringify(submitRes.json?.parts),
    )
    check(
      submitRes.json?.score?.rawTotal === spec.count,
      `part ${part}: rawTotal = ${spec.count}`,
      String(submitRes.json?.score?.rawTotal),
    )
    check(
      submitRes.json?.score?.rawCorrect === spec.count,
      `part ${part}: rawCorrect = ${spec.count} (trả lời đúng hết)`,
      String(submitRes.json?.score?.rawCorrect),
    )
    check(submitRes.json?.score?.total === null, `part ${part}: total NULL (NEVER #9 — một part lẻ không phải section)`)

    const submitQuestions = submitRes.json?.questions ?? []
    check(
      submitQuestions.length === spec.count,
      `part ${part}: practice-submit ĐẾM đúng ${spec.count} câu (không phải 200)`,
      `${submitQuestions.length} câu`,
    )
    check(
      submitQuestions.length > 0 && submitQuestions.every((q) => q.part === part),
      `part ${part}: response practice-submit KHÔNG có câu part khác lọt vào`,
    )
  }

  // ── scope=full → toàn bộ 200 câu ────────────────────────────────────────────
  console.log('\n══ scope=full: đúng 200 câu ══')
  {
    const startRes = await start({ identityToken, examId: exam.examId, scope: 'full' })
    check(startRes.status === 200, 'practice-start scope=full → 200', String(startRes.status))
    const attemptId = String(startRes.json?.practiceAttemptId ?? '')
    const startQuestions = startRes.json?.questions ?? []
    check(
      startQuestions.length === TOTAL_QUESTIONS,
      `scope=full: practice-start ĐẾM đúng ${TOTAL_QUESTIONS} câu`,
      `${startQuestions.length} câu`,
    )
    checkNoSecrets(startRes.text, 'scope=full practice-start')

    const answers: Record<string, string> = {}
    for (const [no, id] of exam.byNo) answers[id] = exam.answerByNo.get(no)!

    const submitRes = await submit({ identityToken, practiceAttemptId: attemptId, answers })
    check(submitRes.status === 200, 'practice-submit scope=full → 200', String(submitRes.status))
    check(
      submitRes.json?.score?.rawTotal === TOTAL_QUESTIONS,
      `scope=full: rawTotal = ${TOTAL_QUESTIONS}`,
      String(submitRes.json?.score?.rawTotal),
    )
    check(
      submitRes.json?.score?.rawCorrect === TOTAL_QUESTIONS,
      `scope=full: rawCorrect = ${TOTAL_QUESTIONS} (trả lời đúng hết)`,
      String(submitRes.json?.score?.rawCorrect),
    )
    check(
      submitRes.json?.score?.total === fakeScaled(100) + fakeScaled(100),
      'scope=full: total TRA BẢNG (100 câu Nghe + 100 câu Đọc), không phải raw×5',
      String(submitRes.json?.score?.total),
    )
    check(
      (submitRes.json?.questions ?? []).length === TOTAL_QUESTIONS,
      `scope=full: practice-submit ĐẾM đúng ${TOTAL_QUESTIONS} câu`,
    )
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  if (studentId) await admin.from('students').delete().eq('id', studentId)
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('luyện tập lọc ĐÚNG phạm vi part ở cả 7 part + scope=full'))
