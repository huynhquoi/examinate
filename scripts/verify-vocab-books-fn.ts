import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs, type AppRole } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { bookBytes, fakeRow, fakeRows, type FixtureRow } from './lib/vocab-book-fixture.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const want = h.want
const cleanups: Array<() => PromiseLike<unknown>> = []

const ACTIONS = ['list', 'preview', 'apply', 'set-hidden', 'rename', 'delete', 'words', 'update-word']
const PREFIX = `[VBOOK ${crypto.randomUUID().slice(0, 8)}]`
const NAME = `${PREFIX} Sổ thử`
// The response shape depends on the action; assertions read only what they need.
type Reply = { status: number; body: Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any

async function call(action: string, token: string, body: string | FormData, headers: Record<string, string> = {}): Promise<Reply> {
  const res = await fetch(`${env.apiUrl}/functions/v1/vocab-books?action=${action}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, ...headers },
    body,
    signal: AbortSignal.timeout(30_000),
  })
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Reply['body'] }
}
const callJson = (action: string, token: string, payload: unknown = {}) =>
  call(action, token, JSON.stringify(payload), { 'Content-Type': 'application/json' })

function upload(action: 'preview' | 'apply', token: string, file: Uint8Array<ArrayBuffer> | null, name = NAME, fileHash?: string) {
  const form = new FormData()
  if (file) form.set('file', new File([file], 'so.xlsx'))
  form.set('name', name)
  if (fileHash) form.set('fileHash', fileHash)
  return call(action, token, form)
}
const storedWords = async (bookId: string) =>
  ((await admin.from('vocab_book_words').select('word').eq('book_id', bookId).order('position')).data ?? []).map((w) => w.word)
const booksMade = async () => (await admin.from('vocab_books').select('id').like('name', `${PREFIX}%`)).data?.length

try {
  const newUser = async (role: AppRole, isDisabled = false) => {
    const user = await createUserWithRole(admin, role, { isDisabled })
    cleanups.push(user.cleanup)
    return { id: user.id, ...(await signInAs(env, user)) }
  }
  cleanups.push(() => admin.from('vocab_books').delete().like('name', `${PREFIX}%`))
  const boss = await newUser('admin')
  const token = boss.token
  const three = await bookBytes(fakeRows(3))

  console.log('\n══ cổng role: mọi action ══')
  const denied = {
    teacher: (await newUser('teacher')).token,
    student: (await newUser('student')).token,
    'admin bị vô hiệu': (await newUser('admin', true)).token,
  }
  for (const [label, deniedToken] of Object.entries(denied)) {
    for (const action of ACTIONS) {
      const r = await callJson(action, deniedToken)
      want(r.status === 403 && r.body.error === 'forbidden', `${label} ${action} → 403`, String(r.status))
    }
    want((await upload('apply', deniedToken, three)).status === 403, `${label} gửi file thật → 403`)
  }
  want((await callJson('list', env.anonKey)).status === 401, 'chưa đăng nhập → 401')
  want((await callJson('khong-co', token)).status === 400, 'action lạ → 400')

  console.log('\n══ body và file hỏng ══')
  want((await callJson('preview', token)).status === 400, 'preview không phải form-data → 400')
  want((await upload('preview', token, null)).status === 400, 'thiếu file → 400')
  for (const bad of ['   ', 'x'.repeat(81)]) {
    want((await upload('preview', token, three, bad)).body.error === 'bad_name', `tên sổ dài ${bad.trim().length} → bad_name`)
  }
  const junk = await upload('preview', token, new TextEncoder().encode('không phải excel'))
  want(junk.status === 400 && junk.body.error === 'bad_file', 'file không phải xlsx → bad_file', String(junk.status))
  // 1 byte over reaches the file.size check; 128 KB over is stopped earlier by content-length.
  for (const over of [1, 128 * 1024]) {
    const big = await upload('preview', token, new Uint8Array(5 * 1024 * 1024 + over))
    want(big.status === 413 && big.body.error === 'too_large', `file 5 MB + ${over} byte → 413`, String(big.status))
  }
  const wrong: FixtureRow[] = [fakeRow(1), ...Array.from({ length: 90 }, (_, i) => fakeRow(i + 2, { part: 9 }))]
  const broken = await bookBytes(wrong)
  const badPreview = await upload('preview', token, broken)
  want(badPreview.status === 200 && badPreview.body.ok === false, 'xem trước file lỗi → ok:false')
  want(badPreview.body.issueCount === 90 && badPreview.body.issues?.length === 80, 'trả 80 lỗi đầu + tổng 90')
  want(String(badPreview.body.issuesText).startsWith('Dòng 3:'), 'lỗi kèm số dòng Excel')
  const badApply = await upload('apply', token, broken)
  want(badApply.status === 400 && badApply.body.error === 'invalid_workbook', 'ghi file lỗi → 400')
  want((await booksMade()) === 0, 'chưa có sổ nào bị ghi')

  console.log('\n══ sổ mới ══')
  const preview = await upload('preview', token, three)
  want(preview.body.ok === true && preview.body.bookId === null && preview.body.added === 3, 'xem trước: sổ mới, thêm 3')
  want((await booksMade()) === 0, 'xem trước không ghi gì')
  want((await upload('apply', token, three)).status === 409, 'ghi mà không có fileHash → 409')
  const otherFile = await upload('apply', token, await bookBytes(fakeRows(4)), NAME, preview.body.fileHash)
  want(otherFile.status === 409 && otherFile.body.error === 'stale_preview', 'hash của file khác → stale_preview')
  want((await upload('apply', token, three, `${NAME} khác`, preview.body.fileHash)).status === 409, 'hash của tên khác → 409')
  const made = await upload('apply', token, three, NAME, preview.body.fileHash)
  want(made.status === 200 && made.body.created === true && made.body.added === 3, 'ghi sổ mới', String(made.status))
  const bookId = made.body.bookId as string
  want((await storedWords(bookId)).join() === 'zorvex1,zorvex2,zorvex3', 'từ vào đúng thứ tự')
  const { data: owner } = await admin.from('vocab_books').select('created_by').eq('id', bookId).single()
  want(owner?.created_by === boss.id, 'created_by lấy từ JWT')

  console.log('\n══ nhập lại ══')
  const twice = await upload('apply', token, three, NAME, preview.body.fileHash)
  want(twice.status === 200 && twice.body.added + twice.body.changed + twice.body.removed === 0, 'bấm đúp → 200, 0 thay đổi')
  const again = await upload('preview', token, three, ` ${NAME.toUpperCase()} `)
  want(again.body.bookId === bookId && again.body.unchanged === 3, 'tên khác hoa thường vẫn là sổ cũ, 0 thay đổi')
  const edited = await bookBytes([fakeRow(1, { meaning: 'nghĩa mới' }), fakeRow(3), fakeRow(9)])
  const before = await upload('preview', token, edited)
  want([before.body.added, before.body.changed, before.body.removed].join() === '1,1,1', 'xem trước bản sửa: thêm 1, sửa 1, xoá 1')
  want(before.body.samples?.removed?.join() === 'zorvex2', 'nêu tên từ sẽ bị xoá')
  const swapped = await bookBytes(fakeRows(5))
  await upload('apply', token, swapped, NAME, (await upload('preview', token, swapped)).body.fileHash)
  want((await upload('apply', token, edited, NAME, before.body.fileHash)).status === 409, 'sổ đổi sau khi xem trước → 409')
  want((await storedWords(bookId)).length === 5, '409 thì không ghi gì')
  const reordered = await upload('apply', token, await bookBytes(fakeRows(5).reverse()))
  want(reordered.status === 200 && (await storedWords(bookId))[0] === 'zorvex5', 'chỉ đổi thứ tự → vẫn ghi thứ tự mới')

  console.log('\n══ xem và sửa từng từ ══')
  const page = await callJson('words', token, { bookId })
  want(page.status === 200 && page.body.total === 5 && page.body.book?.id === bookId, 'xem từ trong sổ', String(page.status))
  const found = (await callJson('words', token, { bookId, query: 'ZORVEX3' })).body.words
  want(found?.length === 1 && found[0].word === 'zorvex3', 'tìm theo từ')
  want((await callJson('words', token, { bookId, page: 9 })).body.words?.length === 0, 'trang quá cuối → rỗng')
  for (const bad of [{ part: 8 }, { level: 'Z9' }, { page: 0 }, { edited: 'x' }, { query: 1 }, { bookId: 'abc' }]) {
    want((await callJson('words', token, { bookId, ...bad })).status === 400, `words ${JSON.stringify(bad)} → 400`)
  }
  want((await callJson('words', token, { bookId: crypto.randomUUID() })).status === 404, 'words sổ không có → 404')
  const wordId = found?.[0]?.id as string
  for (const fields of [{ word: 'khac' }, { book_id: null }, {}, []]) {
    want((await callJson('update-word', token, { wordId, fields })).status === 400, `update-word ${JSON.stringify(fields)} → 400`)
  }
  const invalid = await callJson('update-word', token, { wordId, fields: { meaning: ' ', part: 9, tip: 'ok' } })
  want(invalid.status === 400 && Object.keys(invalid.body.fields ?? {}).sort().join() === 'meaning,part', 'lỗi trả theo từng ô')
  want((await callJson('update-word', token, { wordId: crypto.randomUUID(), fields: { tip: 'x' } })).status === 404, 'từ không có → 404')
  const same = await bookBytes(fakeRows(5))
  const beforeEdit = await upload('preview', token, same)
  want(beforeEdit.body.editedOverwrites?.count === 0, 'chưa sửa tay: không có gì bị ghi đè')
  const saved = await callJson('update-word', token, { wordId, fields: { meaning: ' nghĩa sửa tay '.normalize('NFD'), part: '3', tip: '' } })
  want(saved.body.word?.meaning === 'nghĩa sửa tay'.normalize('NFC') && saved.body.word?.part === 3 && saved.body.word?.tip === null && !!saved.body.word?.edited_at,
    'sửa từ: chữ tổ hợp về NFC, cắt khoảng trắng, chữ số thành số, ô trống thành null', String(saved.status))
  want((await callJson('words', token, { bookId, edited: true })).body.total === 1, 'lọc đã sửa tay')
  want((await callJson('words', token, { bookId, query: 'sửa tay'.normalize('NFD') })).body.total === 1, 'tìm bằng chữ tổ hợp (NFD) vẫn ra')
  want((await upload('apply', token, same, NAME, beforeEdit.body.fileHash)).status === 409, 'xem trước rồi mới sửa tay → 409')
  want((await upload('preview', token, same)).body.editedOverwrites?.samples?.join() === 'zorvex3', 'nhập lại: nêu từ sửa tay sẽ bị ghi đè')

  console.log('\n══ quản lý ══')
  const hidden = await callJson('set-hidden', token, { bookId, isHidden: true })
  want(hidden.body.book?.isHidden === true && hidden.body.book?.wordCount === 5, 'ẩn sổ')
  const listed = await callJson('list', token)
  want(listed.body.books?.some((b: { id: string; isHidden: boolean }) => b.id === bookId && b.isHidden), 'list có cả sổ ẩn')
  want((await callJson('set-hidden', token, { bookId, isHidden: 'false' })).status === 400, 'isHidden không phải boolean → 400')
  const second = await upload('apply', token, three, `${PREFIX} Hai`, (await upload('preview', token, three, `${PREFIX} Hai`)).body.fileHash)
  const clash = await callJson('rename', token, { bookId: second.body.bookId, name: NAME.toLowerCase() })
  want(clash.status === 409 && clash.body.error === 'duplicate_book', 'đổi sang tên đã có → duplicate_book', String(clash.status))
  const renamed = await callJson('rename', token, { bookId, name: `${PREFIX}  Tên   mới ` })
  want(renamed.body.book?.name === `${PREFIX} Tên mới`, 'đổi tên, gộp dấu cách thừa', renamed.body.book?.name)
  want((await callJson('rename', token, { bookId, name: '' })).body.error === 'bad_name', 'tên trống → bad_name')
  want((await callJson('delete', token, { bookId: 'abc' })).status === 400, 'bookId sai dạng → 400')
  want((await callJson('set-hidden', token, { bookId, isHidden: false })).status === 200, 'hiện lại sổ để giao')
  const className = `${PREFIX} Lớp`
  const { data: klass } = await admin.from('classes').insert({ name: className, teacher_id: boss.id }).select('id').single()
  cleanups.push(() => admin.from('classes').delete().eq('name', className))
  const { data: assignmentId, error: assignError } = await boss.client.rpc('assignment_create', {
    p_class_id: klass?.id, p_kind: 'vocab_book', p_target_id: bookId, p_parts: null, p_new_words: 2,
    p_due_at: new Date(Date.now() + 3_600_000).toISOString(),
  })
  want(!assignError, 'giao sổ cho lớp', assignError?.message)
  const assigned = await callJson('delete', token, { bookId })
  want(assigned.status === 409 && assigned.body.error === 'has_assignments', 'sổ đang được giao → 409 has_assignments', String(assigned.status))
  want(String(assigned.body.message).includes(className), 'câu báo nêu tên lớp')
  want((await storedWords(bookId)).length === 5, 'sổ bị chặn xoá vẫn còn nguyên từ')
  await boss.client.rpc('assignment_delete', { p_assignment_id: assignmentId })
  want((await callJson('delete', token, { bookId })).status === 200, 'xoá sổ')
  want((await storedWords(bookId)).length === 0, 'xoá sổ thì từ của sổ mất theo')
  for (const [action, extra] of [['delete', {}], ['rename', { name: `${PREFIX} X` }], ['set-hidden', { isHidden: false }]] as const) {
    want((await callJson(action, token, { bookId, ...extra })).status === 404, `${action} sổ đã xoá → 404`)
  }
} finally {
  for (const undo of cleanups.reverse()) {
    const result = (await undo()) as { error?: { message: string } | null }
    if (result?.error) console.warn(`  ⚠ dọn thất bại: ${result.error.message}`)
  }
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('function vocab-books đúng'))
