import { readdirSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { makeVocabFixtures } from './lib/vocab-fixtures.ts'

type Card = { id: string; word: string; meaning: string | null; deckId: string | null; sourceKind: string;
  examTitle: string | null; examHidden: boolean; state: number; reps: number; dueAt: string }

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const check = h.want
const teacherId = await getTeacherId(admin)
const fx = makeVocabFixtures(admin, env.apiUrl, teacherId)
const exam = await buildExam(admin, teacherId, '[VOCAB-TEST] Đề nguồn', 1)

try {
  const A = await fx.mkStudent('A')
  const B = await fx.mkStudent('B')
  const create = (token: string, extra: Record<string, unknown>) =>
    fx.call<{ card: Card; cardId: string }>(token, 'create', { sourceKind: 'manual', ...extra })

  console.log('\n══ Cổng ══')
  check((await fx.call('', 'list')).status === 403, 'thiếu token → 403')
  check((await fx.call(crypto.randomUUID(), 'list')).status === 403, 'token UUID ngẫu nhiên → 403')
  check((await fx.call(A.token, 'drop-table')).status === 400, 'action lạ → 400')
  const raw = await fetch(fx.vocabUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' })
  check(raw.status === 400, 'body không phải JSON → 400', String(raw.status))

  console.log('\n══ create thủ công ══')
  const first = await create(A.token, { word: '  Allocate.', meaning: 'phân bổ' })
  const card = first.json?.card
  check(first.status === 200 && card?.word === 'Allocate', 'create → 200, từ đã chuẩn hoá', `${first.status} ${card?.word}`)
  check(card?.deckId === null && card?.state === 0 && card?.reps === 0 && card?.examTitle === null,
    'thẻ mới: chưa phân loại, state 0, reps 0, không có đề')
  check(Date.parse(card?.dueAt ?? '') <= Date.now() + 1000, 'thẻ mới đến hạn ngay')
  const dup = await create(A.token, { word: '  ALLOCATE.' })
  check(dup.status === 409 && dup.json?.error === 'duplicate_word' && dup.json?.cardId === card?.id,
    'trùng khác hoa thường → 409 duplicate_word + cardId thẻ cũ', `${dup.status} ${dup.json?.error}`)

  console.log('\n══ create 400 ══')
  const examId = exam.examId
  const { data: q101 } = await admin.from('questions').select('group_id').eq('id', exam.byNo.get(101)!).single()
  const groupId = q101!.group_id as string
  const bad400: Array<[string, Record<string, unknown>]> = [
    ['word rỗng', { word: '  ' }], ['word 61 ký tự', { word: 'x'.repeat(61) }],
    ['sourceKind lạ', { word: 'k1', sourceKind: 'exam' }], ['manual + examId', { word: 'k2', examId }],
    ['practice thiếu groupId', { word: 'k3', sourceKind: 'practice', examId }],
    ['examId không phải UUID', { word: 'k4', sourceKind: 'practice', examId: 'abc', groupId }],
    ['context 301 ký tự', { word: 'k5', contextSentence: 'x'.repeat(301) }],
    ['FK nguồn không tồn tại', { word: 'k6', sourceKind: 'practice', examId: crypto.randomUUID(), groupId }],
    ['dictation kèm questionId', { word: 'k7', sourceKind: 'dictation', examId, groupId, questionId: exam.byNo.get(101) }],
  ]
  for (const [label, extra] of bad400) {
    const r = await create(A.token, extra)
    check(r.status === 400, `${label} → 400`, String(r.status))
  }

  console.log('\n══ create có nguồn đề ══')
  const practice = await create(A.token, { word: 'revenue', sourceKind: 'practice', examId, groupId,
    questionId: exam.byNo.get(101), contextSentence: 'Revenue  rose\nsharply.' })
  check(practice.status === 200 && practice.json?.card.examTitle === '[VOCAB-TEST] Đề nguồn'
    && practice.json?.card.examHidden === false, 'practice → examTitle đúng, examHidden false')
  const dict = await create(A.token, { word: 'invoice', sourceKind: 'dictation', examId, groupId })
  check(dict.status === 200 && dict.json?.card.sourceKind === 'dictation', 'dictation → 200')
  await admin.from('exams').update({ is_disabled: true }).eq('id', examId)
  const hidden = await fx.call<{ cards: Card[] }>(A.token, 'list', { q: 'revenue' })
  check(hidden.json?.cards[0]?.examHidden === true, 'đề bị ẩn → list vẫn trả thẻ, examHidden true')

  console.log('\n══ NEVER #7: studentId trong body bị bỏ qua ══')
  const spoof = await create(A.token, { word: 'spoof', studentId: B.id })
  const { data: spoofRow } = await admin.from('vocab_cards').select('student_id').eq('id', spoof.json?.card.id ?? '').single()
  check(spoofRow?.student_id === A.id, 'thẻ thuộc em A dù body gửi studentId em B')

  console.log('\n══ list ══')
  const bCard = (await create(B.token, { word: 'confidential', meaning: 'bí mật' })).json!.card
  await create(A.token, { word: 'a_b' })
  const listA = await fx.call<{ cards: Card[]; total: number }>(A.token, 'list')
  check(!listA.json?.cards.some((c) => c.id === bCard.id), 'list em A KHÔNG có thẻ em B')
  const upper = await fx.call<{ cards: Card[] }>(A.token, 'list', { q: 'ALLOC' })
  check(upper.json?.cards.length === 1 && upper.json.cards[0].word === 'Allocate', 'q không phân biệt hoa thường')
  const underscore = await fx.call<{ cards: Card[] }>(A.token, 'list', { q: '_' })
  check(underscore.json?.cards.map((c) => c.word).join() === 'a_b', "q='_' chỉ khớp từ chứa '_' (wildcard đã escape)",
    underscore.json?.cards.map((c) => c.word).join())
  await create(A.token, { word: 'axb' })
  const star = (await create(A.token, { word: 'a*b' })).json!.card
  const starDup = await create(A.token, { word: 'A*B' })
  check(starDup.status === 409 && starDup.json?.cardId === star.id, "trùng 'a*b' → cardId đúng thẻ 'a*b', không phải 'axb'")
  const starQ = await fx.call<{ cards: Card[] }>(A.token, 'list', { q: 'a*b' })
  check(starQ.json?.cards.some((c) => c.id === star.id) ?? false, "q='a*b' tìm thấy thẻ 'a*b'")
  await fx.insertCards(A.id, Array.from({ length: 50 }, (_, i) => `bulk${i}`))
  const total = await fx.countRows('vocab_cards', A.id)
  const p1 = await fx.call<{ cards: Card[]; total: number; pageSize: number }>(A.token, 'list')
  const p2 = await fx.call<{ cards: Card[]; total: number }>(A.token, 'list', { page: 2 })
  check(p1.json?.cards.length === 50 && p1.json.pageSize === 50 && p1.json.total === total, 'trang 1: 50 thẻ, total đúng')
  check(p2.json?.cards.length === total - 50, 'trang 2: phần còn lại', `${p2.json?.cards.length} / ${total - 50}`)
  check(new Set([...p1.json!.cards, ...p2.json!.cards].map((c) => c.id)).size === total, 'hai trang không trùng thẻ')

  console.log('\n══ update ══')
  const up = await fx.call<{ card: Card }>(A.token, 'update', { cardId: card!.id, meaning: 'cấp phát' })
  check(up.status === 200 && up.json?.card.meaning === 'cấp phát', 'sửa nghĩa → 200')
  const clear = await fx.call<{ card: Card }>(A.token, 'update', { cardId: card!.id, meaning: null })
  check(clear.json?.card.meaning === null, 'meaning: null → xoá nghĩa')
  const rename = await fx.call(A.token, 'update', { cardId: card!.id, word: 'Revenue' })
  check(rename.status === 409 && rename.json?.error === 'duplicate_word', 'đổi word trùng thẻ khác → 409')
  check((await fx.call(A.token, 'update', { cardId: card!.id })).status === 400, 'không có trường để sửa → 400')
  check((await fx.call(A.token, 'update', { cardId: 'x', meaning: 'y' })).status === 400, 'cardId sai định dạng → 400')
  const foreign = await fx.call(A.token, 'update', { cardId: bCard.id, meaning: 'hack' })
  const { data: bRow } = await admin.from('vocab_cards').select('meaning').eq('id', bCard.id).single()
  check(foreign.status === 403 && bRow?.meaning === 'bí mật', 'sửa thẻ em B → 403, thẻ B không đổi')

  console.log('\n══ delete ══')
  check((await fx.call(A.token, 'delete', { cardId: bCard.id })).status === 403, 'xoá thẻ em B → 403')
  check((await fx.call(A.token, 'delete', { cardId: card!.id })).status === 200, 'xoá thẻ của mình → 200')
  check((await fx.call(A.token, 'delete', { cardId: card!.id })).status === 403, 'xoá lại → 403')

  console.log('\n══ exam-counts + list lọc theo examId ══')
  const countsA = await fx.call<{ counts: Array<{ examId: string; count: number }> }>(A.token, 'exam-counts')
  check(countsA.status === 200 && countsA.json?.counts.length === 1
    && countsA.json.counts[0].examId === examId && countsA.json.counts[0].count === 2,
    'exam-counts em A: đúng 1 đề, 2 thẻ (không tính thẻ thủ công); không lọc is_disabled', JSON.stringify(countsA.json))
  const countsB = await fx.call<{ counts: unknown[] }>(B.token, 'exam-counts')
  check(countsB.status === 200 && countsB.json?.counts.length === 0, 'exam-counts em B rỗng (không thấy thẻ em A)')
  check((await fx.call('', 'exam-counts')).status === 403, 'exam-counts thiếu token → 403')
  const byExam = await fx.call<{ cards: Card[]; total: number }>(A.token, 'list', { examId })
  check(byExam.status === 200 && byExam.json?.total === 2
    && byExam.json.cards.every((c) => ['revenue', 'invoice'].includes(c.word)), 'list examId chỉ trả thẻ của đề đó', String(byExam.json?.total))
  const byExamB = await fx.call<{ total: number }>(B.token, 'list', { examId })
  check(byExamB.json?.total === 0, 'list examId của em B không thấy thẻ em A')
  const byOther = await fx.call<{ total: number }>(A.token, 'list', { examId: crypto.randomUUID() })
  check(byOther.status === 200 && byOther.json?.total === 0, 'list examId của đề khác → 0 thẻ')
  check((await fx.call(A.token, 'list', { examId: 'khong-phai-uuid' })).status === 400, 'list examId sai dạng → 400')

  console.log('\n══ Tĩnh: không đọc bảng đề, không lấy studentId từ body ══')
  const dir = new URL('../supabase/functions/vocab/', import.meta.url)
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    const src = readFileSync(new URL(file, dir), 'utf8')
    check(!/from\(['"](questions|question_groups)['"]/.test(src), `${file}: không from('questions'|'question_groups')`)
    check(!/body\.studentId/.test(src), `${file}: không đọc body.studentId`)
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await fx.cleanup()
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('function vocab (thẻ) đúng — cổng, chuẩn hoá, sở hữu, phân trang'))
