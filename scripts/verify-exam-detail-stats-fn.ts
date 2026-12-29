import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { FORGED_TOKEN, makeStudentAccounts } from './lib/account-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import {
  cleanupScoreConversion,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const h = makeHarness()
const check = h.want

const fn = (name: string) => `${env.apiUrl}/functions/v1/${name}`

type PartStat = { part: number; correct: number; total: number }
type StatsResponse = { submittedAttempts?: number; parts?: PartStat[]; error?: string }
type Score = { rawCorrect: number | null; rawTotal: number | null }
type DetailResponse = { score?: Score; questions?: { part: number }[] }
type NeighborRef = { id: string; title: string } | null
type ExamDetailResponse = { neighbors?: { prev: NeighborRef; next: NeighborRef }; exam?: { id: string } }

const post = async <T>(name: string, body: unknown, token?: string) => {
  const r = await postFunction(fn(name), body, token)
  return { status: r.status, text: r.text, json: r.json as T | null }
}
const stats = (body: unknown, token?: string) => post<StatsResponse>('practice-history', { action: 'part-stats', ...(body as object) }, token)

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[PART-STATS-TEST] Đề chính', 5)
const examNeighbor = await buildExam(admin, teacherId, '[PART-STATS-TEST] Đề bên cạnh', 2)
const scoresBefore = await snapshotScoreConversion(admin)

const accounts = makeStudentAccounts(admin, env, teacherId)

try {
  await seedScoreConversion(admin)
  const { token: tokenA, id: studentIdA } = await accounts.mk('Nguyen Van Stats A')
  const { token: tokenB } = await accounts.mk('Tran Thi Stats B')

  const answersFor = (nos: number[]) =>
    Object.fromEntries(nos.map((n) => [exam.byNo.get(n)!, exam.answerByNo.get(n)!]))
  const attemptIds: string[] = []

  // Full test: q7 + 101..104 answered right, q105 LEFT BLANK.
  const startFull = await post<{ practiceAttemptId?: string }>('practice-start', {
    examId: exam.examId, scope: 'full',
  }, tokenA)
  const full = String(startFull.json?.practiceAttemptId ?? '')
  const subFull = await post('practice-submit', {
    practiceAttemptId: full, answers: answersFor([7, 101, 102, 103, 104]),
  }, tokenA)
  check(subFull.status === 200, 'fixture: nộp lượt full (bỏ trống 1 câu Part 5)', String(subFull.status))
  attemptIds.push(full)

  // Part 5 attempt: all wrong-ish (only first answered, rest blank).
  const startPart = await post<{ practiceAttemptId?: string }>('practice-start', {
    examId: exam.examId, scope: 'part', parts: [5],
  }, tokenA)
  const part = String(startPart.json?.practiceAttemptId ?? '')
  const subPart = await post('practice-submit', {
    practiceAttemptId: part, answers: answersFor([101]),
  }, tokenA)
  check(subPart.status === 200, 'fixture: nộp lượt part 5 (bỏ trống 4 câu)', String(subPart.status))
  attemptIds.push(part)

  // Open attempt must not count.
  await post('practice-start', { examId: exam.examId, scope: 'part', parts: [5] }, tokenA)

  console.log('\n══ (a) part-stats khớp tổng raw_total/raw_correct + số câu theo Part của từng lượt ══')
  const mine = await stats({ examId: exam.examId }, tokenA)
  {
    check(mine.status === 200, 'HTTP 200', String(mine.status))
    check(mine.json?.submittedAttempts === 2, 'submittedAttempts = 2 (lượt dở bị bỏ)', String(mine.json?.submittedAttempts))
    const parts = mine.json?.parts ?? []
    const details = await Promise.all(
      attemptIds.map((id) => post<DetailResponse>('practice-history', {
        action: 'detail', practiceAttemptId: id,
      }, tokenA)),
    )
    const expectTotal = new Map<number, number>()
    let sumTotal = 0
    let sumCorrect = 0
    for (const d of details) {
      sumTotal += d.json?.score?.rawTotal ?? 0
      sumCorrect += d.json?.score?.rawCorrect ?? 0
      for (const q of d.json?.questions ?? []) expectTotal.set(q.part, (expectTotal.get(q.part) ?? 0) + 1)
    }
    check(parts.reduce((s, p) => s + p.total, 0) === sumTotal, 'Σ total theo Part = Σ raw_total của các lượt', `${sumTotal}`)
    check(parts.reduce((s, p) => s + p.correct, 0) === sumCorrect, 'Σ correct theo Part = Σ raw_correct của các lượt', `${sumCorrect}`)
    for (const [p, n] of expectTotal) {
      check(parts.find((x) => x.part === p)?.total === n, `Part ${p}: total = số câu trong phạm vi các lượt`, String(n))
    }
    const p5 = parts.find((p) => p.part === 5)
    check(p5?.total === 10 && p5?.correct === 5, 'Part 5: 5/10 — câu bỏ trống nằm trong mẫu số', JSON.stringify(p5))
    check(parts.map((p) => p.part).join() === '2,5', 'parts sắp tăng, chỉ Part có lượt', parts.map((p) => p.part).join())
  }

  console.log('\n══ (b) bảo mật: studentId từ token, token rác 403, examId sai 400 ══')
  {
    const other = await stats({ examId: exam.examId }, tokenB)
    check(other.status === 200 && other.json?.submittedAttempts === 0, 'em B không thấy số liệu của em A', JSON.stringify(other.json))
    const spoof = await stats({ examId: exam.examId, studentId: studentIdA }, tokenB)
    check(spoof.json?.submittedAttempts === 0, 'studentId trong body bị BỎ QUA', JSON.stringify(spoof.json))
    const garbage = await stats({ examId: exam.examId }, FORGED_TOKEN)
    check(garbage.status === 403, 'token rác → 403', String(garbage.status))
    const missing = await stats({ examId: exam.examId })
    check(missing.status === 403, 'thiếu token → 403', String(missing.status))
    const badExam = await stats({ examId: 'khong-phai-uuid' }, tokenA)
    check(badExam.status === 400, 'examId sai dạng → 400', String(badExam.status))
  }

  console.log('\n══ (c) bật is_disabled: part-stats vẫn 200, cùng số; detail đề ẩn 404 ══')
  {
    await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)
    const r = await stats({ examId: exam.examId }, tokenA)
    check(r.status === 200, 'part-stats VẪN 200 khi đề ẩn', String(r.status))
    check(JSON.stringify(r.json) === JSON.stringify(mine.json), 'cùng số liệu như trước khi ẩn')
    const d = await post<ExamDetailResponse>('practice-exam', { action: 'detail', examId: exam.examId }, tokenA)
    check(d.status === 404, 'practice-exam detail đề ẩn vẫn 404 (không đổi)', String(d.status))
    await admin.from('exams').update({ is_disabled: false }).eq('id', exam.examId)
  }

  console.log('\n══ (d) practice-exam detail trả neighbors đúng shape ══')
  {
    const far = '2100-01-02T00:00:00Z'
    await admin.from('exams').update({ created_at: far }).eq('id', exam.examId)
    await admin.from('exams').update({ created_at: '2100-01-01T00:00:00Z' }).eq('id', examNeighbor.examId)
    const d = await post<ExamDetailResponse>('practice-exam', { action: 'detail', examId: exam.examId }, tokenA)
    check(d.status === 200, 'HTTP 200', String(d.status))
    check(d.json?.exam?.id === exam.examId, 'exam giữ nguyên shape')
    const nb = d.json?.neighbors
    check(nb !== undefined && 'prev' in nb && 'next' in nb, 'có neighbors.{prev,next}')
    check(nb?.prev === null, 'đề mới nhất (2100-01-02): prev = null', JSON.stringify(nb?.prev))
    check(nb?.next?.id === examNeighbor.examId && typeof nb?.next?.title === 'string', 'next = đề bên cạnh {id,title}', JSON.stringify(nb?.next))
    const dn = await post<ExamDetailResponse>('practice-exam', { action: 'detail', examId: examNeighbor.examId }, tokenA)
    check(dn.json?.neighbors?.prev?.id === exam.examId, 'chiều ngược lại: prev của đề bên cạnh = đề chính', JSON.stringify(dn.json?.neighbors?.prev))
  }

  console.log('\n══ studentId không đọc từ body ══')
  {
    const src = await readFile(new URL('../supabase/functions/practice-history/part-stats-action.ts', import.meta.url), 'utf8')
    check(!src.includes('body.studentId'), 'part-stats-action.ts: KHÔNG có "body.studentId"')
  }

  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  await accounts.cleanup()
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, examNeighbor.examId)
}

process.exit(h.summary('part-stats + neighbors đúng — mẫu số theo phạm vi lượt, studentId từ token'))
