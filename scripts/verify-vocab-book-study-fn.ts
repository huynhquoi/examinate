import { createClient } from '@supabase/supabase-js'
import ExcelJS from 'exceljs'
import { getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { fakeRow, fakeRows } from './lib/vocab-book-fixture.ts'
import { makeVocabFixtures } from './lib/vocab-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const want = h.want
const fx = makeVocabFixtures(admin, env, await getTeacherId(admin))
const PREFIX = `[VSTUDY ${crypto.randomUUID().slice(0, 8)}]`

// The response shape depends on the action; assertions read only what they need.
type Body = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (token: string, action: string, extra: Body = {}) => {
  const r = await fx.call<Body>(token, action, extra)
  return { status: r.status, body: (r.json ?? {}) as Body }
}
const words = (rows: Body[] | undefined) => (rows ?? []).map((r) => r.word).join()
const cardOf = async (studentId: string, word: string) =>
  (await admin.from('vocab_cards').select('*').eq('student_id', studentId).eq('word', word).maybeSingle()).data as Body | null
const eventsOf = async (studentId: string) =>
  (await admin.from('vocab_review_events').select('id', { count: 'exact', head: true }).eq('student_id', studentId)).count
const ratingsOf = async (studentId: string) =>
  ((await admin.from('vocab_review_events').select('rating').eq('student_id', studentId).order('reviewed_at')).data ?? []).map((r) => r.rating).join()
const makeDue = (studentId: string) =>
  admin.from('vocab_cards').update({ due_at: new Date(Date.now() - 60_000).toISOString() }).eq('student_id', studentId)

async function exportText(token: string): Promise<string> {
  const res = await fetch(fx.vocabUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'export' }),
  })
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await res.arrayBuffer())
  return JSON.stringify(wb.worksheets.map((sheet) => sheet.getSheetValues()))
}

try {
  const [A, B, C] = [await fx.mkStudent('Book A'), await fx.mkStudent('Book B'), await fx.mkStudent('Book C')]
  const rows = fakeRows(60)
  rows[1] = fakeRow(2, { level: 'C1', part: 7, tests_count: 6, example: 'x'.repeat(301) })
  rows[2] = fakeRow(3, { level: null, part: null, tests_count: 1, meaning: 'nghĩa 100% lạ, (thử)' })
  const book = await fx.applyBook(`${PREFIX} 2020`, rows)
  await fx.applyBook(`${PREFIX} 2024`, [fakeRow(1, { meaning: 'nghĩa sổ mới' })])
  const plain = await fx.applyBook(`${PREFIX} trơn`, [{ word: 'plinvex', meaning: 'nghĩa trơn' }])
  const { data: stored } = await admin.from('vocab_book_words').select('id, word').eq('book_id', book)
  const wordId = (n: number) => stored!.find((w) => w.word === `zorvex${n}`)!.id as string
  const learn = (token: string, n: number, rating: unknown = 3) => call(token, 'book-learn', { wordId: wordId(n), rating })
  const mine = async (token: string) => ((await call(token, 'book-list')).body.books as Body[]).find((b) => b.id === book)
  const hide = (is_hidden: boolean) => admin.from('vocab_books').update({ is_hidden }).eq('id', book)

  console.log('\n══ đọc sổ ══')
  const fresh = await mine(A.token)
  want(fresh?.wordCount === 60 && fresh.learnedCount === 0 && fresh.dueCount === 0, 'book-list: 60 từ, 0 đã học', JSON.stringify(fresh))
  const p1 = await call(A.token, 'book-words', { bookId: book })
  want(p1.status === 200 && p1.body.words.length === 50 && p1.body.total === 60, 'book-words trang 1: 50/60', p1.status === 200 ? '' : JSON.stringify(p1))
  want(p1.body.words[0].word === 'zorvex1' && p1.body.words[9].word === 'zorvex10', 'giữ đúng thứ tự trong sổ')
  want(p1.body.words.every((w: Body) => w.status === 'new'), 'mọi từ đang là "new"')
  want((await call(A.token, 'book-words', { bookId: book, page: 2 })).body.words.length === 10, 'trang 2: 10 từ')
  const far = await call(A.token, 'book-words', { bookId: book, page: 99 })
  want(far.status === 200 && far.body.page === 1 && far.body.words.length === 50, 'trang quá cuối → về trang 1')
  want(JSON.stringify(p1.body.facets) === '{"level":true,"part":true,"tests":true}', 'facets: sổ đủ dữ liệu lọc')
  want(JSON.stringify((await call(A.token, 'book-words', { bookId: plain })).body.facets) === '{"level":false,"part":false,"tests":false}',
    'facets: sổ trơn không có gì để lọc')

  console.log('\n══ lọc ══')
  const filtered = async (f: Body) => (await call(A.token, 'book-words', { bookId: book, ...f })).body
  want(words((await filtered({ levels: ['C1'] })).words) === 'zorvex2', 'cấp độ C1')
  want((await filtered({ levels: ['B1', 'C1'] })).total === 59, 'nhiều cấp độ')
  want(words((await filtered({ part: 7 })).words) === 'zorvex2', 'Part 7')
  want(words((await filtered({ minTests: 5 })).words) === 'zorvex2', 'gặp từ 5 đề')
  want(words((await filtered({ q: '100% lạ, (' })).words) === 'zorvex3', 'tìm theo nghĩa, ký tự đặc biệt không phá câu lọc')
  want(words((await filtered({ q: 'ZORVEX60' })).words) === 'zorvex60', 'tìm theo từ, không phân biệt hoa thường')
  want((await filtered({ q: 'không-có' })).total === 0, 'không khớp → 0')
  for (const bad of [{ levels: ['D1'] }, { levels: 'B1' }, { part: 8 }, { part: '5' }, { minTests: 0 }, { q: 5 }]) {
    want((await call(A.token, 'book-words', { bookId: book, ...bad })).status === 400, `lọc sai ${JSON.stringify(bad)} → 400`)
  }
  want((await call(A.token, 'book-words', { bookId: 'x' })).status === 400, 'bookId sai dạng → 400')
  want((await call(A.token, 'book-words', { bookId: crypto.randomUUID() })).body.error === 'book_not_found', 'sổ không có → book_not_found')

  console.log('\n══ book-new / book-learn ══')
  const n1 = (await call(A.token, 'book-new', { bookId: book })).body
  want(n1.words.length === 20 && n1.totalNew === 60 && n1.words[0].word === 'zorvex1', 'book-new: 20 từ đầu, còn 60')
  want(n1.words[0].detail.exampleVi === 'Cái zorvex1 màu xanh.' && Boolean(n1.words[0].previews), 'có chi tiết và previews')
  want((await fx.countRows('vocab_cards', A.id)) === 0, 'chỉ xem thì chưa tạo thẻ nào')
  const l1 = await learn(A.token, 1)
  const c1 = await cardOf(A.id, 'zorvex1')
  want(l1.status === 200 && l1.body.card.reps === 1 && l1.body.card.id === c1?.id, 'học từ mới → thẻ reps=1', JSON.stringify(l1.body))
  want(c1?.source_kind === 'book' && c1.meaning === 'nghĩa bịa số 1' && c1.last_review_at !== null, 'thẻ book, chép nghĩa, đã chấm')
  want(new Date(c1!.due_at).getTime() > Date.now(), 'hạn ôn nằm ở tương lai')
  await learn(A.token, 2, 4)
  want((await cardOf(A.id, 'zorvex2'))?.context_sentence.length === 300, 'câu ví dụ 301 ký tự → cắt còn 300')
  want((await eventsOf(A.id)) === 2, 'mỗi lần học ghi một dòng nhật ký')
  want((await ratingsOf(A.id)) === '3,4', 'học từ mới lưu mức chấm', await ratingsOf(A.id))
  const again = await learn(A.token, 1)
  want(again.status === 409 && again.body.error === 'review_conflict', 'học lại từ đã học → 409')
  want((await learn(A.token, 3, 5)).status === 400 && (await call(A.token, 'book-learn', { wordId: 'x', rating: 3 })).status === 400, 'rating/wordId sai → 400')
  want(words((await call(A.token, 'book-new', { bookId: book })).body.words).startsWith('zorvex3,'), 'book-new bỏ qua từ đã học')

  for (const n of [10, 11, 12]) {
    const before = await eventsOf(A.id)
    const race = await Promise.all([learn(A.token, n), learn(A.token, n)])
    const { count } = await admin.from('vocab_cards').select('id', { count: 'exact', head: true }).eq('student_id', A.id).eq('word', `zorvex${n}`)
    want(race.map((r) => r.status).sort().join() === '200,409' && count === 1 && (await eventsOf(A.id)) === before! + 1,
      `đua 2 lần zorvex${n} → một thẻ, một lần chấm`, race.map((r) => r.status).join())
  }
  const other = await mine(B.token)
  want(other?.learnedCount === 0 && (await mine(A.token))?.learnedCount === 5, 'em B không thấy tiến độ của A')

  console.log('\n══ từ tự thêm chưa ôn ══')
  const deck = (await call(B.token, 'deck-create', { name: 'Bộ B' })).body.deck.id
  await call(B.token, 'create', { word: 'Zorvex4', meaning: 'nghĩa của em', sourceKind: 'manual', deckId: deck })
  want((await mine(B.token))?.learnedCount === 0, 'từ tự thêm chưa ôn → chưa tính là đã học')
  want((await learn(B.token, 4, 2)).status === 200, 'book-learn trên thẻ reps=0 → 200')
  want((await ratingsOf(B.id)) === '2', 'học thẻ đã có sẵn lưu mức chấm', await ratingsOf(B.id))
  const c4 = await cardOf(B.id, 'Zorvex4')
  want(c4?.reps === 1 && c4.meaning === 'nghĩa của em' && c4.deck_id === deck && c4.source_kind === 'manual', 'giữ nghĩa, bộ, nguồn của học viên')
  await call(B.token, 'create', { word: 'zorvex5', sourceKind: 'manual' })
  const race0 = await Promise.all([learn(B.token, 5), learn(B.token, 5)])
  want(race0.map((r) => r.status).sort().join() === '200,409', 'đua trên thẻ reps=0 → 200 + 409')

  console.log('\n══ due ══')
  await makeDue(A.id)
  await call(A.token, 'create', { word: 'ownword', sourceKind: 'manual' })
  const all = (await call(A.token, 'due')).body
  want(all.totalDue === 6 && all.bookName === null, 'due không lọc: 5 từ sổ + 1 từ tự thêm')
  const dueCard = (rows: Body[], word: string) => rows.find((c) => c.word === word)
  want(dueCard(all.cards, 'zorvex1')?.detail.meaning === 'nghĩa sổ mới', 'từ ở nhiều sổ → lấy sổ tên lớn nhất')
  want(dueCard(all.cards, 'ownword')?.detail === null, 'từ không có trong sổ → detail null')
  const byBook = (await call(A.token, 'due', { book })).body
  want(byBook.totalDue === 5 && byBook.bookName === `${PREFIX} 2020`, 'due theo sổ: 5 từ')
  want(dueCard(byBook.cards, 'zorvex1')?.detail.meaning === 'nghĩa bịa số 1', 'lọc theo sổ → detail của đúng sổ đó')
  want((await mine(A.token))?.dueCount === 5, 'book-list: 5 đến hạn')
  want((await filtered({ q: 'zorvex1' })).words[0].status === 'due', 'book-words: trạng thái due')
  want((await call(A.token, 'due', { book, deck: 'uncategorized' })).status === 400, 'lọc cả bộ lẫn sổ → 400')
  want(words((await call(A.token, 'due', { deck: 'uncategorized' })).body.cards) === 'ownword', '"Chưa phân loại" không lẫn từ sổ')

  console.log('\n══ từ sổ không lẫn vào sổ tự thêm ══')
  want(words((await call(A.token, 'list')).body.cards) === 'ownword', 'list')
  want(words((await call(A.token, 'list', { deck: 'uncategorized' })).body.cards) === 'ownword', 'list Chưa phân loại')
  const beforeExport = await exportText(A.token)
  want(beforeExport.includes('ownword') && !beforeExport.includes('zorvex'), 'file Excel xuất ra không có từ trong sổ')
  const decks = (await call(A.token, 'deck-list')).body
  want(decks.total.cardCount === 1 && decks.uncategorized.cardCount === 1 && decks.uncategorized.dueCount === 1, 'deck-list: số thẻ chỉ tính từ tự thêm')
  want(decks.total.dueCount === all.totalDue, 'deck-list: tổng đến hạn khớp số thẻ của phiên ôn tất cả', JSON.stringify(decks.total))
  want(!JSON.stringify((await call(A.token, 'exam-counts')).body).includes('null'), 'exam-counts không có đề rỗng')
  want(JSON.stringify((await call(A.token, 'stats')).body).match(/"(total|totalCards|cardCount)":6/) !== null, 'stats đếm MỌI thẻ',
    JSON.stringify((await call(A.token, 'stats')).body).slice(0, 160))
  const home = await postFunction(`${env.apiUrl}/functions/v1/student-home`, {}, A.token)
  want(JSON.stringify(home.json).includes('"vocabDue":6'), 'trang chủ đếm MỌI thẻ đến hạn')

  console.log('\n══ thẻ sổ chỉ đọc ══')
  const upd = await call(A.token, 'update', { cardId: c1!.id, meaning: 'sửa' })
  const del = await call(A.token, 'delete', { cardId: c1!.id })
  want(upd.status === 404 && del.status === 404 && (await cardOf(A.id, 'zorvex1'))?.meaning === 'nghĩa bịa số 1', 'update/delete → 404, thẻ y nguyên')
  want((await call(B.token, 'update', { cardId: c1!.id, meaning: 'x' })).status === 403 && (await call(B.token, 'delete', { cardId: c1!.id })).status === 403,
    'em khác → 403 gộp')
  const own = await cardOf(A.id, 'ownword')
  const ren = await call(A.token, 'update', { cardId: own!.id, word: 'ZORVEX1' })
  want(ren.status === 409 && ren.body.error === 'duplicate_word' && ren.body.cardId === null, 'đổi tên trùng từ sổ → 409, không chỉ tới thẻ sổ')
  want((await call(A.token, 'review', { cardId: c1!.id, rating: 3, expectedReps: 1, reps: 1 })).status === 200, 'review thẻ sổ vẫn chạy')

  console.log('\n══ tự thêm từ đã học trong sổ ══')
  const before2 = await cardOf(A.id, 'zorvex2')
  const adopt = await call(A.token, 'create', { word: 'Zorvex2', sourceKind: 'manual' })
  const after2 = await cardOf(A.id, 'Zorvex2')
  want(adopt.status === 200 && after2?.id === before2?.id && after2?.source_kind === 'manual', 'thẻ sổ → thành từ tự thêm')
  want(after2?.reps === 1 && after2.stability === before2?.stability && after2.due_at === before2?.due_at, 'giữ nguyên lịch ôn')
  want(after2?.meaning === null && after2?.context_sentence === null, 'bỏ trống → không giữ nghĩa và câu của sổ')
  const adoptedExport = await exportText(A.token)
  want(adoptedExport.includes('Zorvex2') && !adoptedExport.includes('nghĩa bịa') && !adoptedExport.includes('xxxxx'),
    'file Excel có từ em tự thêm lại, không có nội dung của sổ')
  await call(A.token, 'create', { word: 'zorvex10', meaning: 'nghĩa mới', sourceKind: 'manual' })
  want((await cardOf(A.id, 'zorvex10'))?.meaning === 'nghĩa mới', 'có nhập nghĩa → dùng nghĩa của em')
  want((await call(A.token, 'create', { word: 'zorvex2', sourceKind: 'manual' })).body.error === 'duplicate_word', 'thêm lần nữa → duplicate_word')

  console.log('\n══ thêm từ trong sổ vào bộ riêng ══')
  const D = await fx.mkStudent('Book D')
  const file = (deckId: unknown, ...ns: number[]) => call(D.token, 'book-file', { deckId, wordIds: ns.map(wordId) })
  const dA = (await call(D.token, 'deck-create', { name: 'Bộ một' })).body.deck.id as string
  const dB = (await call(D.token, 'deck-create', { name: 'Bộ hai' })).body.deck.id as string
  const f1 = await file(dA, 21, 22)
  want(f1.status === 200 && f1.body.filed === 2 && f1.body.deckName === 'Bộ một', 'thêm 2 từ chưa học vào bộ', JSON.stringify(f1))
  want((await mine(D.token))?.learnedCount === 0, 'thêm vào bộ chưa tính là đã học')
  const inDeck = (await call(D.token, 'list', { deck: dA })).body
  want(inDeck.total === 2 && inDeck.cards[0].sourceKind === 'book' && (await call(D.token, 'list')).body.total === 2, 'hiện trong bộ và trong "Tất cả"')
  want((await call(D.token, 'list', { deck: 'uncategorized' })).body.total === 0, 'không lọt vào Chưa phân loại')
  want(!(await exportText(D.token)).includes('zorvex'), 'file Excel xuất ra vẫn không có từ của sổ')
  const dl = (await call(D.token, 'deck-list')).body
  want(dl.total.cardCount === 2 && dl.total.dueCount === 2 && dl.decks.find((x: Body) => x.id === dA).cardCount === 2, 'deck-list đếm đúng, không đếm đôi', JSON.stringify(dl.total))
  const dueDeck = (await call(D.token, 'due', { deck: dA })).body
  want(dueDeck.totalDue === 2 && dueDeck.cards[0].detail !== null, 'ôn riêng bộ đó, có chi tiết từ sổ')
  want((await call(D.token, 'book-words', { bookId: book, q: 'zorvex21' })).body.words[0].deckId === dA, 'book-words cho biết từ đang ở bộ nào')
  want((await learn(D.token, 21)).status === 200 && (await cardOf(D.id, 'zorvex21'))?.deck_id === dA, 'học từ đó → vẫn ở trong bộ')
  const learnt = await cardOf(D.id, 'zorvex21')
  await file(dB, 21)
  const moved = await cardOf(D.id, 'zorvex21')
  want(moved?.deck_id === dB && moved.reps === 1 && moved.due_at === learnt?.due_at, 'thêm vào bộ khác → chuyển bộ, giữ lịch ôn')
  await call(D.token, 'create', { word: 'zorvex23', meaning: 'của em', sourceKind: 'manual' })
  await file(dB, 23)
  const kept = await cardOf(D.id, 'zorvex23')
  want(kept?.deck_id === dB && kept.meaning === 'của em' && kept.source_kind === 'manual', 'từ em tự thêm → chỉ đổi bộ, giữ nghĩa của em')
  want((await call(D.token, 'update', { cardId: learnt!.id, deckId: dA, meaning: 'sửa' })).status === 404, 'vẫn không sửa được nghĩa của sổ')
  const c22 = await cardOf(D.id, 'zorvex22')
  want((await call(D.token, 'update', { cardId: c22!.id, deckId: null })).status === 200 && (await cardOf(D.id, 'zorvex22')) === null, 'gỡ từ chưa học khỏi bộ → bỏ thẻ')
  await call(D.token, 'update', { cardId: learnt!.id, deckId: null })
  want((await cardOf(D.id, 'zorvex21'))?.reps === 1, 'gỡ từ đã học khỏi bộ → giữ tiến độ')
  await file(dA, 21, 24)
  await call(D.token, 'create', { word: 'zorvex21', sourceKind: 'manual' })
  want((await cardOf(D.id, 'zorvex21'))?.deck_id === dA, 'tự thêm lại không chọn bộ → vẫn ở bộ cũ')
  const dropped = await call(D.token, 'deck-delete', { deckId: dA })
  want(dropped.body.movedCards === 1 && (await cardOf(D.id, 'zorvex24')) === null && (await cardOf(D.id, 'zorvex21'))?.deck_id === null,
    'xoá bộ → từ sổ chưa học bị bỏ, từ tự thêm về Chưa phân loại')
  for (const n of [26, 27, 28]) {
    const [graded] = await Promise.all([learn(D.token, n), file(dB, n)])
    const both = await cardOf(D.id, `zorvex${n}`)
    want(graded.status === 200 && both?.reps === 1 && both.deck_id === dB, `chấm và thêm vào bộ cùng lúc (zorvex${n}) → không mất cái nào`, `${graded.status}`)
  }
  want((await file(deck, 25)).status === 403 && (await cardOf(D.id, 'zorvex25')) === null, 'bộ của em khác → 403')
  for (const bad of [{ deckId: dB, wordIds: [] }, { deckId: dB, wordIds: ['x'] }, { deckId: null, wordIds: [wordId(25)] }, { deckId: dB, wordIds: Array(51).fill(wordId(25)) }]) {
    want((await call(D.token, 'book-file', bad)).status === 400, 'book-file tham số sai → 400')
  }

  console.log('\n══ trần 1.000 thẻ ══')
  await fx.insertCards(C.id, Array.from({ length: 1000 }, (_, i) => `cap${i}`))
  want((await learn(C.token, 1)).status === 200, 'đủ 1.000 từ tự thêm vẫn học được từ sổ')
  want((await call(C.token, 'create', { word: 'zorvex1', sourceKind: 'manual' })).body.error === 'card_cap_reached', 'chuyển từ sổ thành tự thêm → card_cap_reached')
  want((await cardOf(C.id, 'zorvex1'))?.source_kind === 'book', 'thẻ sổ còn nguyên')

  console.log('\n══ sổ ẩn ══')
  const deckA = (await call(A.token, 'deck-create', { name: 'Bộ A' })).body.deck.id
  await hide(true)
  want((await mine(A.token)) === undefined, 'biến khỏi book-list')
  for (const [action, extra] of [['book-words', { bookId: book }], ['book-new', { bookId: book }], ['due', { book }], ['book-learn', { wordId: wordId(20), rating: 3 }], ['book-file', { deckId: deckA, wordIds: [wordId(20)] }]] as const) {
    const r = await call(A.token, action, extra)
    want(r.status === 404 && r.body.error === 'book_not_found', `${action} → 404 book_not_found`)
  }
  await makeDue(A.id)
  const hidden = (await call(A.token, 'due')).body
  want(hidden.totalDue === 6 && dueCard(hidden.cards, 'zorvex11')?.detail === null, 'due không lọc vẫn trả từ đã học, không kèm chi tiết sổ ẩn')
  await hide(false)

  console.log('\n══ nhập lại sổ ══')
  await fx.applyBook(`${PREFIX} 2020`, rows.filter((_, i) => i !== 11))
  want((await mine(A.token))?.learnedCount === 4 && (await cardOf(A.id, 'zorvex12'))?.reps === 1, 'bỏ một từ khỏi sổ → thẻ đã học vẫn còn')

  console.log('\n══ harness tự kiểm ══')
  want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await admin.from('vocab_books').delete().like('name', `${PREFIX}%`)
  await fx.cleanup()
}

process.exit(h.summary('học từ trong sổ dùng chung đúng — tiến độ riêng, một lần chấm, thẻ sổ chỉ đọc'))
