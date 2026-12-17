import { createClient } from '@supabase/supabase-js'
import { getTeacherId } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { makeVocabFixtures } from './lib/vocab-fixtures.ts'

type Card = { id: string; word: string; deckId: string | null }
type Deck = { id: string; name: string; cardCount: number; dueCount: number }
type DeckList = { decks: Deck[]; uncategorized: { cardCount: number; dueCount: number }; total: { cardCount: number; dueCount: number } }

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const check = h.want
const fx = makeVocabFixtures(admin, env.apiUrl, await getTeacherId(admin))

const statuses = (rs: Array<{ status: number; json: Record<string, unknown> | null }>) =>
  rs.map((r) => `${r.status}${r.status === 409 ? `:${String(r.json?.error)}` : ''}`).sort().join(',')

try {
  const A = await fx.mkStudent('Deck A')
  const B = await fx.mkStudent('Deck B')
  const C = await fx.mkStudent('Deck C')
  const deckCreate = (token: string, name: unknown) => fx.call<{ deck: Deck }>(token, 'deck-create', { name })
  const create = (token: string, word: string, deckId: string | null = null) =>
    fx.call<{ card: Card }>(token, 'create', { word, sourceKind: 'manual', deckId })
  const listIds = async (token: string, deck: unknown) =>
    ((await fx.call<{ cards: Card[] }>(token, 'list', { deck })).json?.cards ?? []).map((c) => c.word).sort().join()

  console.log('\n══ deck-create / deck-rename ══')
  const a1 = await deckCreate(A.token, '  Văn   phòng ')
  check(a1.status === 200 && a1.json?.deck.name === 'Văn phòng', 'deck-create → 200, tên đã gộp khoảng trắng')
  const dupDeck = await deckCreate(A.token, 'VĂN PHÒNG')
  check(dupDeck.status === 409 && dupDeck.json?.error === 'duplicate_deck', 'tên trùng khác hoa thường → 409 duplicate_deck')
  check((await deckCreate(A.token, '   ')).status === 400, 'tên rỗng → 400')
  check((await deckCreate(A.token, 'x'.repeat(41))).status === 400, 'tên 41 ký tự → 400')
  const a2 = await deckCreate(A.token, 'Part 7')
  const b1 = await deckCreate(B.token, 'Văn phòng')
  check(b1.status === 200, 'em khác dùng cùng tên bộ → 200')
  const A1 = a1.json!.deck.id
  const A2 = a2.json!.deck.id
  const B1 = b1.json!.deck.id
  const ren = await fx.call<{ deck: Deck }>(A.token, 'deck-rename', { deckId: A2, name: 'Part 7 – email' })
  check(ren.status === 200 && ren.json?.deck.name === 'Part 7 – email', 'deck-rename của mình → 200')
  const renDup = await fx.call(A.token, 'deck-rename', { deckId: A2, name: 'văn phòng' })
  check(renDup.status === 409 && renDup.json?.error === 'duplicate_deck', 'đổi tên trùng bộ khác → 409')
  check((await fx.call(A.token, 'deck-rename', { deckId: B1, name: 'chiếm' })).status === 403, 'đổi tên bộ em B → 403')

  console.log('\n══ Bộ khác chủ ══')
  check((await create(A.token, 'intrude', B1)).status === 403, 'create với deckId bộ em B → 403')
  const own = (await create(A.token, 'agenda', A1)).json!.card
  check(own.deckId === A1, 'create vào bộ của mình → deckId đúng')
  check((await fx.call(A.token, 'update', { cardId: own.id, deckId: B1 })).status === 403, 'update deckId bộ em B → 403')
  check((await fx.call(A.token, 'list', { deck: B1 })).status === 403, 'list deck = bộ em B → 403')
  check((await fx.call(A.token, 'list', { deck: 'office' })).status === 400, 'deck không phải UUID/uncategorized → 400')

  console.log('\n══ Chuyển bộ ══')
  await create(A.token, 'memo')
  const moved = await fx.call<{ card: Card }>(A.token, 'update', { cardId: own.id, deckId: A2 })
  check(moved.status === 200 && moved.json?.card.deckId === A2, 'update {deckId: A2} → 200')
  check(await listIds(A.token, A2) === 'agenda', "list deck=A2 chỉ có 'agenda'")
  const back = await fx.call<{ card: Card }>(A.token, 'update', { cardId: own.id, deckId: null })
  check(back.json?.card.deckId === null, 'update {deckId: null} → chưa phân loại')
  check(await listIds(A.token, 'uncategorized') === 'agenda,memo', 'list uncategorized đúng tập thẻ')
  check(await listIds(A.token, A2) === '', 'list deck=A2 rỗng sau khi chuyển ra')

  console.log('\n══ deck-list ══')
  await create(A.token, 'deadline', A1)
  await create(A.token, 'invoice', A1)
  await admin.from('vocab_cards').update({ due_at: new Date(Date.now() + 86_400_000).toISOString() })
    .eq('student_id', A.id).eq('word', 'invoice')
  const dl = (await fx.call<DeckList>(A.token, 'deck-list')).json!
  const byName = new Map(dl.decks.map((d) => [d.name, d]))
  check(dl.decks.map((d) => d.name).join('|') === 'Part 7 – email|Văn phòng', 'decks sắp theo tên')
  check(byName.get('Văn phòng')?.cardCount === 2 && byName.get('Văn phòng')?.dueCount === 1, 'bộ A1: 2 thẻ, 1 đến hạn')
  check(byName.get('Part 7 – email')?.cardCount === 0, 'bộ rỗng: 0 thẻ')
  check(dl.uncategorized.cardCount === 2 && dl.uncategorized.dueCount === 2, 'chưa phân loại: 2 thẻ, 2 đến hạn')
  check(dl.total.cardCount === (await fx.countRows('vocab_cards', A.id)) && dl.total.dueCount === 3, 'total khớp admin đếm')

  console.log('\n══ deck-delete ══')
  const { data: inDeck } = await admin.from('vocab_cards').update({ reps: 4, stability: 2.5, state: 2 })
    .eq('student_id', A.id).eq('deck_id', A1).select('id')
  const del = await fx.call<{ movedCards: number }>(A.token, 'deck-delete', { deckId: A1 })
  check(del.status === 200 && del.json?.movedCards === 2, 'deck-delete → movedCards 2', JSON.stringify(del.json))
  const { data: after } = await admin.from('vocab_cards').select('deck_id, reps, stability, state')
    .in('id', (inDeck ?? []).map((r) => r.id))
  check(after?.length === 2 && after.every((r) => r.deck_id === null && r.reps === 4 && r.stability === 2.5 && r.state === 2),
    'thẻ còn, về chưa phân loại, cột FSRS y nguyên')
  check((await fx.call(A.token, 'deck-delete', { deckId: B1 })).status === 403, 'deck-delete bộ em B → 403')
  const { count: bDeck } = await admin.from('vocab_decks').select('id', { count: 'exact', head: true }).eq('id', B1)
  check(bDeck === 1, 'bộ em B vẫn còn')

  console.log('\n══ Race trần thẻ: em C có 998 thẻ, 5 create song song ══')
  await fx.insertCards(C.id, Array.from({ length: 998 }, (_, i) => `cap${i}`))
  const cardRace = await Promise.all([0, 1, 2, 3, 4].map((i) => create(C.token, `race${i}`)))
  check(statuses(cardRace) === '200,200,409:card_cap_reached,409:card_cap_reached,409:card_cap_reached',
    'đúng 2 × 200 + 3 × 409 card_cap_reached', statuses(cardRace))
  check(await fx.countRows('vocab_cards', C.id) === 1000, 'em C dừng đúng 1000 thẻ')

  console.log('\n══ Race trần bộ: em C có 48 bộ, 5 deck-create song song ══')
  const { error: deckSeed } = await admin.from('vocab_decks')
    .insert(Array.from({ length: 48 }, (_, i) => ({ student_id: C.id, name: `seed ${i}` })))
  check(!deckSeed, 'chèn 48 bộ fixture', deckSeed?.message)
  const deckRace = await Promise.all([0, 1, 2, 3, 4].map((i) => deckCreate(C.token, `race deck ${i}`)))
  check(statuses(deckRace) === '200,200,409:deck_cap_reached,409:deck_cap_reached,409:deck_cap_reached',
    'đúng 2 × 200 + 3 × 409 deck_cap_reached', statuses(deckRace))
  check(await fx.countRows('vocab_decks', C.id) === 50, 'em C dừng đúng 50 bộ')

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await fx.cleanup()
}

process.exit(h.summary('function vocab (bộ từ) đúng — sở hữu bộ, chuyển/xoá bộ giữ lịch, trần race-safe'))
