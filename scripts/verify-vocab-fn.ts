import { readdirSync, readFileSync } from 'node:fs'
import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { makeVocabFixtures } from './lib/vocab-fixtures.ts'

type Card = { id: string; word: string; meaning: string | null; deckId: string | null; sourceKind: string;
  examTitle: string | null; examHidden: boolean; state: number; reps: number; dueAt: string;
  scheduledDays: number; difficulty: number; status: string }

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const check = h.want
const teacherId = await getTeacherId(admin)
const fx = makeVocabFixtures(admin, env, teacherId)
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
  check(p1.json?.cards.length === 10 && p1.json.pageSize === 10 && p1.json.total === total, 'trang 1: 10 thẻ, total đúng')
  check(p2.json?.cards.length === 10, 'trang 2: 10 thẻ tiếp theo', `${p2.json?.cards.length}`)
  const last = await fx.call<{ cards: Card[] }>(A.token, 'list', { page: Math.ceil(total / 10) })
  check(last.json?.cards.length === total - 10 * (Math.ceil(total / 10) - 1), 'trang cuối: phần còn lại')
  check(new Set([...p1.json!.cards, ...p2.json!.cards].map((c) => c.id)).size === 20, 'hai trang không trùng thẻ')


  console.log('\n══ list: lọc trạng thái, sắp xếp, tìm rộng, DTO mới ══')
  const C = await fx.mkStudent('C')
  const D = await fx.mkStudent('D')
  const day = 86_400_000
  const at = (ms: number) => new Date(Date.now() + ms).toISOString()
  const { data: deckRow } = await admin.from('vocab_decks').insert({ student_id: C.id, name: 'Bộ lọc' }).select('id').single()
  const seed = [
    { word: 'zeta', meaning: 'due thật', due_at: at(-day), state: 2, scheduled_days: 5, difficulty: 3.2, reps: 4 },
    { word: 'Alpha', meaning: 'đang học 1', due_at: at(day), state: 1, scheduled_days: 0, difficulty: 6, reps: 1 },
    { word: 'beta', meaning: 'đang học 2', due_at: at(2 * day), state: 0 },
    { word: 'gamma', meaning: 'đã nhớ', due_at: at(10 * day), state: 2, scheduled_days: 10, difficulty: 2, reps: 6, deck_id: deckRow!.id },
    { word: 'delta', meaning: 'tìm "a,b (x) 100%_"', context_sentence: 'It cost 100%_ extra, (a,b) "quoted" \\ slash.', due_at: at(3 * day), state: 3 },
  ]
  const { error: seedErr } = await admin.from('vocab_cards').insert(
    seed.map((r) => ({ student_id: C.id, source_kind: 'manual', scheduled_days: 0, difficulty: 0, reps: 0,
      context_sentence: null, deck_id: null, ...r })))
  if (seedErr) throw new Error(`seed thẻ lọc: ${seedErr.message}`)
  await fx.insertCards(D.id, ['alphaD'])
  type L = { cards: Card[]; total: number }
  const words = (r: { json: L | null }) => r.json?.cards.map((c) => c.word).join()
  const lc = (extra: Record<string, unknown>) => fx.call<L>(C.token, 'list', extra)

  check(words(await lc({})) === 'zeta,Alpha,beta,delta,gamma', 'sort mặc định = đến hạn sớm nhất', words(await lc({})))
  check(words(await lc({ sort: 'az' })) === 'Alpha,beta,delta,gamma,zeta', 'sort az', words(await lc({ sort: 'az' })))
  check((await lc({ sort: 'recent' })).json?.cards.at(0)?.word !== undefined, 'sort recent → 200')
  check((await lc({ sort: 'lung-tung' })).status === 400, 'sort lạ → 400')
  check((await lc({ status: 'x' })).status === 400, 'status lạ → 400')
  const st = Object.fromEntries(await Promise.all(['due', 'learning', 'remembered'].map(async (s) => [s, await lc({ status: s })])))
  check(words(st.due) === 'zeta', 'status due: chỉ thẻ quá hạn (kể cả state Review)', words(st.due))
  check(words(st.learning) === 'Alpha,beta,delta', 'status learning: chưa đến hạn, state ≠ 2', words(st.learning))
  check(words(st.remembered) === 'gamma', 'status remembered: chưa đến hạn, state 2', words(st.remembered))
  check(st.due.json!.total + st.learning.json!.total + st.remembered.json!.total === 5, 'ba trạng thái cộng đủ 5 thẻ')
  const top = (await lc({})).json!.cards[0]
  check(top.status === 'due' && top.scheduledDays === 5 && top.difficulty === 3.2 && top.reps === 4,
    'DTO có status, scheduledDays, difficulty', JSON.stringify(top))
  check(words(await lc({ q: 'đang học' })) === 'Alpha,beta', 'q khớp NGHĨA', words(await lc({ q: 'đang học' })))
  check(words(await lc({ q: 'cost 100' })) === 'delta', 'q khớp CÂU NGỮ CẢNH')
  for (const q of ['a,b', '(x)', '100%_', '"quoted"', '\\ slash', '(a,b) "q']) {
    const r = await lc({ q })
    check(r.status === 200 && words(r) === (q === '(a,b) "q' ? 'delta' : 'delta'), `q đặc biệt ${JSON.stringify(q)} → 200, đúng 1 thẻ`, `${r.status} ${words(r)}`)
  }
  check((await lc({ q: '%' })).json?.total === 1 && (await lc({ q: '_' })).json?.total === 1, "q '%' và '_' chỉ khớp ký tự thật")
  check(words(await lc({ deck: deckRow!.id, status: 'remembered', q: 'nhớ' })) === 'gamma', 'bộ lọc kết hợp: deck + status + q')
  check(words(await lc({ deck: 'uncategorized', status: 'learning', sort: 'az' })) === 'Alpha,beta,delta', 'uncategorized + learning + az')
  check(words(await fx.call<L>(D.token, 'list', { q: 'alpha' })) === 'alphaD', 'q không lẫn thẻ em khác')

  console.log('\n══ stats ══')
  await admin.from('vocab_review_events').insert([
    { student_id: C.id, reviewed_at: at(-1000) }, { student_id: C.id, reviewed_at: at(-2000) },
    { student_id: C.id, reviewed_at: at(-3 * day) }, { student_id: C.id, reviewed_at: at(-30 * day) },
  ])
  type S = { total: number; due: number; learning: number; remembered: number; reviewsPerDay: Array<{ day: string; count: number }> }
  const stats = await fx.call<S>(C.token, 'stats')
  const sj = stats.json
  check(stats.status === 200 && sj?.total === 5 && sj.due === 1 && sj.learning === 3 && sj.remembered === 1,
    'stats: total 5 = due 1 + learning 3 + remembered 1', JSON.stringify(sj))
  check(sj !== null && sj.due + sj.learning + sj.remembered === sj.total, 'stats: ba nhóm cộng đủ total')
  check(sj?.reviewsPerDay.length === 14, 'stats: 14 ngày')
  const sum = sj?.reviewsPerDay.reduce((n, d) => n + d.count, 0)
  check(sum === 3, 'stats: 3 lần ôn trong 14 ngày (lần cách 30 ngày bị loại)', String(sum))
  const statsD = (await fx.call<S>(D.token, 'stats')).json
  check(statsD?.total === 1 && statsD.reviewsPerDay.every((d) => d.count === 0), 'stats em D: chỉ thẻ/event của em D')
  check((await fx.call('', 'stats')).status === 403, 'stats thiếu token → 403')
  check((await fx.call<S>(C.token, 'stats', { studentId: D.id })).json?.total === 5, 'stats: studentId trong body bị bỏ qua')

  console.log('\n══ export xlsx ══')
  const exportXlsx = async (token: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch(fx.vocabUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'export', ...extra }) })
    return { res, bytes: Buffer.from(await res.arrayBuffer()) }
  }
  const sheetRows = async (bytes: Buffer) => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(bytes as unknown as ArrayBuffer)
    const ws = wb.worksheets[0]
    const rows: unknown[][] = []
    ws.eachRow((row) => rows.push((row.values as unknown[]).slice(1)))
    return { rows, ws }
  }
  const ex = await exportXlsx(C.token, { sort: 'az' })
  check(ex.res.status === 200 && (ex.res.headers.get('content-type') ?? '').includes('spreadsheetml'), 'export → 200 + content-type xlsx')
  const parsed = await sheetRows(ex.bytes)
  check(parsed.rows[0].join('|') === 'Từ|Nghĩa|Câu ví dụ|Bộ|Đề nguồn|Trạng thái|Lần ôn tới|Khoảng cách (ngày)|Số lần ôn|Ngày thêm',
    'export: đúng 10 cột tiêu đề', parsed.rows[0].join('|'))
  check(parsed.rows.length === 6 && parsed.rows.slice(1).map((r) => r[0]).join() === 'Alpha,beta,delta,gamma,zeta',
    'export: đủ 5 thẻ, đúng thứ tự sort', parsed.rows.slice(1).map((r) => r[0]).join())
  const gammaRow = parsed.rows.find((r) => r[0] === 'gamma')!
  check(gammaRow[3] === 'Bộ lọc' && gammaRow[5] === 'Đã ghi nhớ' && gammaRow[7] === 10 && gammaRow[8] === 6 && gammaRow[6] instanceof Date,
    'export: bộ, trạng thái, khoảng cách, số lần ôn, ngày là ô Date', JSON.stringify(gammaRow))
  const filtered = await sheetRows((await exportXlsx(C.token, { status: 'learning', q: 'đang học' })).bytes)
  check(filtered.rows.slice(1).map((r) => r[0]).sort().join() === 'Alpha,beta', 'export theo bộ lọc status + q')
  const byDeck = await sheetRows((await exportXlsx(C.token, { deck: deckRow!.id })).bytes)
  check(byDeck.rows.length === 2 && byDeck.rows[1][0] === 'gamma', 'export theo bộ')
  await admin.from('vocab_cards').insert({ student_id: C.id, source_kind: 'manual', word: 'evil', meaning: '=1+1' })
  const evil = await sheetRows((await exportXlsx(C.token, { q: 'evil' })).bytes)
  let formulas = 0
  evil.ws.eachRow((row) => row.eachCell((cell) => { if (cell.type === ExcelJS.ValueType.Formula) formulas++ }))
  check(formulas === 0 && evil.rows[1][1] === '=1+1', 'export: "=1+1" giữ nguyên là chuỗi, không có ô công thức')
  const exD = await sheetRows((await exportXlsx(D.token)).bytes)
  check(exD.rows.length === 2 && exD.rows[1][0] === 'alphaD', 'export em D: không có thẻ em C')
  check((await exportXlsx('')).res.status === 403, 'export thiếu token → 403')
  check((await exportXlsx(crypto.randomUUID())).res.status === 403, 'export token lạ → 403')
  check((await exportXlsx(C.token, { sort: 'x' })).res.status === 400, 'export sort lạ → 400')
  const spoofEx = await sheetRows((await exportXlsx(D.token, { studentId: C.id })).bytes)
  check(spoofEx.rows.length === 2, 'export: studentId trong body bị bỏ qua')
  check((await exportXlsx(D.token, { deck: deckRow!.id })).res.status === 403, 'export bộ của em khác → 403')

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
