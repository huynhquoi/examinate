import { createClient } from '@supabase/supabase-js'
import { getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { makeVocabFixtures } from './lib/vocab-fixtures.ts'

type Preview = { rating: number; intervalSeconds: number }
type DueCard = { id: string; word: string; deckId: string | null; state: number; reps: number; previews: Preview[] }
type Due = { cards: DueCard[]; totalDue: number; deckName: string | null }
type Reviewed = { card: { id: string; dueAt: string; state: number; reps: number; intervalSeconds: number } }

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const check = h.want
const fx = makeVocabFixtures(admin, env, await getTeacherId(admin))

const PAST = () => new Date(Date.now() - 60_000).toISOString()
const FUTURE = () => new Date(Date.now() + 86_400_000).toISOString()
const near = (actual: number, expected: number, slack = 5) => Math.abs(actual - expected) <= slack

try {
  const A = await fx.mkStudent('Review A')
  const B = await fx.mkStudent('Review B')
  const D = await fx.mkStudent('Review D')
  const due = (token: string, deck?: unknown) => fx.call<Due>(token, 'due', deck === undefined ? {} : { deck })
  const review = (token: string, cardId: unknown, rating: unknown, reps: unknown) =>
    fx.call<Reviewed>(token, 'review', { cardId, rating, reps })
  const words = async (token: string, deck?: unknown) =>
    ((await due(token, deck)).json?.cards ?? []).map((c) => c.word).sort().join()
  const row = async (word: string, studentId = A.id) =>
    (await admin.from('vocab_cards').select('*').eq('student_id', studentId).eq('word', word).single()).data!

  const A1 = (await fx.call<{ deck: { id: string } }>(A.token, 'deck-create', { name: 'Office' })).json!.deck.id
  const A2 = (await fx.call<{ deck: { id: string } }>(A.token, 'deck-create', { name: 'Travel' })).json!.deck.id
  const B1 = (await fx.call<{ deck: { id: string } }>(B.token, 'deck-create', { name: 'Office' })).json!.deck.id
  await fx.insertCards(A.id, ['agenda', 'invoice'], A1)
  await fx.insertCards(A.id, ['luggage'], A2)
  await fx.insertCards(A.id, ['memo', 'later'])
  await fx.insertCards(B.id, ['foreign'], B1)
  await admin.from('vocab_cards').update({ due_at: FUTURE() }).eq('student_id', A.id).eq('word', 'later')

  console.log('\n══ due ══')
  const all = await due(A.token)
  check(all.status === 200 && (await words(A.token)) === 'agenda,invoice,luggage,memo',
    'chỉ thẻ đến hạn của em A (không lẫn em B, không lẫn thẻ chưa đến hạn)')
  check(all.json?.totalDue === 4 && all.json?.deckName === null, 'totalDue 4, deckName null khi không lọc')
  const p = all.json!.cards[0].previews
  check(p.map((x) => x.rating).join() === '1,2,3,4', 'previews đủ 4 mức, rating 1..4')
  check(p.every((x, i) => i === 0 || x.intervalSeconds >= p[i - 1].intervalSeconds), 'khoảng tăng dần Quên ≤ Khó ≤ Được ≤ Dễ')
  check(near(p[2].intervalSeconds, 600) && p[3].intervalSeconds >= 86_400, 'thẻ mới: Được ≈ 600s, Dễ ≥ 1 ngày', JSON.stringify(p))

  console.log('\n══ Lọc bộ ══')
  const d1 = await due(A.token, A1)
  check(d1.status === 200 && (await words(A.token, A1)) === 'agenda,invoice' && d1.json?.deckName === 'Office',
    'deck=A1 chỉ thẻ bộ A1 + deckName đúng')
  check((await words(A.token, 'uncategorized')) === 'memo', "deck='uncategorized' chỉ thẻ chưa phân loại đến hạn")
  check((await due(A.token, B1)).status === 403, 'deck = bộ em B → 403')
  check((await due(A.token, 'office')).status === 400, 'deck sai định dạng → 400')

  console.log('\n══ review ══')
  const agenda = all.json!.cards.find((c) => c.word === 'agenda')!
  const good = await review(A.token, agenda.id, 3, 0)
  check(good.status === 200 && good.json?.card.state === 1 && good.json?.card.reps === 1, 'Được trên thẻ mới → state 1, reps 1')
  const events = async (cardId: string) =>
    (await admin.from('vocab_review_events').select('id', { count: 'exact', head: true }).eq('card_id', cardId)).count
  check((await events(agenda.id)) === 1, 'một lần ôn → đúng 1 hàng vocab_review_events')
  const logged = await admin.from('vocab_review_events').select('rating').eq('card_id', agenda.id).single()
  check(logged.data?.rating === 3, 'nhật ký ôn lưu đúng mức chấm', String(logged.data?.rating ?? logged.error?.message))
  const dueIn = (Date.parse(good.json!.card.dueAt) - Date.now()) / 1000
  check(near(good.json!.card.intervalSeconds, 600) && near(dueIn, 600, 15), 'hẹn ≈ +10 phút', `${dueIn}s`)
  check(!(await words(A.token)).includes('agenda'), 'agenda không còn trong due')

  await fx.insertCards(A.id, ['clock'])
  const clockId = (await row('clock')).id
  const forged = await fx.call<Reviewed>(A.token, 'review', {
    cardId: clockId, rating: 3, reps: 0, now: '2030-01-01T00:00:00Z', dueAt: '2030-01-01T00:00:00Z',
  })
  const forgedIn = (Date.parse(forged.json?.card.dueAt ?? '') - Date.now()) / 1000
  check(forged.status === 200 && near(forgedIn, 600, 15), 'now/dueAt client gửi bị bỏ qua: hẹn theo đồng hồ server', `${forgedIn}s`)

  await admin.from('vocab_cards').update({ due_at: PAST() }).eq('id', agenda.id)
  const good2 = await review(A.token, agenda.id, 3, 1)
  const r2 = await row('agenda')
  check(good2.status === 200 && r2.state === 2 && r2.scheduled_days >= 1, 'Được lần nữa (đã đến hạn) → state 2, scheduled_days ≥ 1',
    `state ${r2.state}, days ${r2.scheduled_days}`)
  await admin.from('vocab_cards').update({ due_at: PAST() }).eq('id', agenda.id)
  const again = await review(A.token, agenda.id, 1, 2)
  const r3 = await row('agenda')
  check(again.status === 200 && r3.state === 3 && r3.lapses === 1, 'Quên trên thẻ state 2 → state 3, lapses 1')
  const last = await admin.from('vocab_review_events').select('rating').eq('card_id', agenda.id).order('reviewed_at', { ascending: false }).limit(1).single()
  check(last.data?.rating === 1, 'lần ôn sau lưu mức Quên', String(last.data?.rating ?? last.error?.message))
  check(r3.stability > 0 && r3.last_review_at !== null && r3.reps === 3, 'round-trip: stability > 0, last_review_at có, reps 3')

  console.log('\n══ Chuyển bộ giữ lịch ══')
  const moved = await fx.call(A.token, 'update', { cardId: agenda.id, deckId: A2 })
  const r4 = await row('agenda')
  check(moved.status === 200 && r4.deck_id === A2 && r4.due_at === r3.due_at && r4.stability === r3.stability &&
    r4.reps === r3.reps && r4.lapses === r3.lapses && r4.state === r3.state, 'update {deckId} → cột FSRS y nguyên')
  await admin.from('vocab_cards').update({ due_at: PAST() }).eq('id', agenda.id)
  check((await words(A.token, A2)) === 'agenda,luggage', 'due của bộ mới thấy thẻ khi đến hạn')

  console.log('\n══ 409 chống chấm đúp ══')
  const memo = (await due(A.token, 'uncategorized')).json!.cards[0]
  const stale = await review(A.token, agenda.id, 3, 0)
  check(stale.status === 409 && stale.json?.error === 'review_conflict', 'reps cũ → 409 review_conflict')
  const race = await Promise.all([review(A.token, memo.id, 3, 0), review(A.token, memo.id, 3, 0)])
  check(race.map((r) => r.status).sort().join() === '200,409', '2 review song song cùng reps → 1 × 200 + 1 × 409',
    race.map((r) => r.status).join())
  check((await row('memo')).reps === 1, 'reps chỉ tăng 1')
  check((await events(memo.id)) === 1, '409 + 200 song song → chỉ 1 event (409 không ghi nhật ký)')
  check((await events(agenda.id)) === 3, 'agenda ôn 3 lần thành công → 3 event, 409 stale không thêm')

  console.log('\n══ 403 ══')
  const foreign = await row('foreign', B.id)
  check((await review(A.token, foreign.id, 3, 0)).status === 403, 'em A review thẻ em B → 403')
  check((await review(A.token, crypto.randomUUID(), 3, 0)).status === 403, 'thẻ không tồn tại → 403')
  const foreignAfter = await row('foreign', B.id)
  check(foreignAfter.reps === 0 && foreignAfter.due_at === foreign.due_at, 'thẻ em B không đổi')

  console.log('\n══ 400 ══')
  const invoice = (await row('invoice')).id
  for (const [rating, label] of [[0, '0'], [5, '5'], ['3', "'3'"], [2.5, '2.5']] as const) {
    check((await review(A.token, invoice, rating, 0)).status === 400, `rating ${label} → 400`)
  }
  check((await fx.call(A.token, 'review', { cardId: invoice, rating: 3 })).status === 400, 'reps thiếu → 400')
  check((await review(A.token, invoice, 3, -1)).status === 400, 'reps âm → 400')
  check((await review(A.token, 'abc', 3, 0)).status === 400, 'cardId không phải UUID → 400')
  check((await row('invoice')).reps === 0, 'request 400 không chấm thẻ')

  console.log('\n══ Giới hạn lô ══')
  await fx.insertCards(D.id, Array.from({ length: 55 }, (_, i) => `bulk${i}`))
  const bulk = await due(D.token)
  check(bulk.json?.cards.length === 50 && bulk.json?.totalDue === 55, '55 thẻ đến hạn → cards 50, totalDue 55')

  console.log('\n══ student-home vocabDue ══')
  const home = await postFunction(`${env.apiUrl}/functions/v1/student-home`, {}, A.token)
  const { count: expected } = await admin.from('vocab_cards').select('id', { count: 'exact', head: true })
    .eq('student_id', A.id).lte('due_at', new Date().toISOString())
  const vocabDue = (home.json?.stats as { vocabDue?: number } | undefined)?.vocabDue
  check(home.status === 200 && vocabDue === expected && expected === 3,
    'stats.vocabDue = tổng thẻ đến hạn của A trên mọi bộ (gồm chưa phân loại), không tính của B', `${vocabDue} vs ${expected}`)

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await fx.cleanup()
}

process.exit(h.summary('function vocab (ôn FSRS) đúng — due lọc bộ, review chống chấm đúp, ô trang chủ'))
