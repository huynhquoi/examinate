import { noteExcerpt, notePlainText } from '../src/features/annotate/notebook/note-plain-text.ts'
import { createNoteSaveQueue } from '../src/features/annotate/notebook/note-save-queue.ts'
import type { NoteContent, SaveStatus } from '../src/features/annotate/notebook/notebook-types.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const p = (...texts: string[]): NoteContent => ({
  type: 'paragraph',
  content: texts.map((text) => ({ type: 'text', text })),
})
const doc = (...content: NoteContent[]): NoteContent => ({ type: 'doc', content })

console.log('══ chữ thuần ══')
want(notePlainText(doc({ type: 'paragraph' })) === '', 'đoạn trống → rỗng')
want(notePlainText(doc(p('   '), p(' '))) === '', 'chỉ khoảng trắng → rỗng')
want(notePlainText(doc(p('un', 'happy'))) === 'unhappy', 'đổi định dạng giữa từ không chèn khoảng trắng')
const list = { type: 'bulletList', content: ['một', 'hai'].map((t) => ({ type: 'listItem', content: [p(t)] })) }
want(notePlainText(doc(p('đầu'), list)) === 'đầu một hai', 'đoạn và mục danh sách tách nhau bằng khoảng trắng')
want(noteExcerpt(doc(p('ngắn'))) === 'ngắn', 'ngắn thì giữ nguyên')
want(Array.from(noteExcerpt(doc(p('😀'.repeat(200))))).length === 120, 'dài thì cắt còn 120 ký tự, không vỡ emoji')

function setup(delayMs = 20) {
  const writes: Array<[string, string | null]> = []
  const statuses: SaveStatus[] = []
  const ctl = { fail: false, slow: 0, active: 0, maxActive: 0 }
  const queue = createNoteSaveQueue({
    delayMs,
    onStatus: (s) => statuses.push(s),
    write: async (id, content) => {
      ctl.maxActive = Math.max(ctl.maxActive, ++ctl.active)
      await sleep(ctl.slow)
      ctl.active--
      if (ctl.fail) throw new Error('mất mạng')
      writes.push([id, content && notePlainText(content)])
    },
  })
  return { queue, writes, ctl, last: () => statuses.at(-1)?.kind }
}

console.log('══ hàng đợi lưu ══')
{
  const t = setup()
  t.queue.change('q1', doc(p('a')))
  t.queue.change('q1', doc(p('ab')))
  want(t.writes.length === 0 && t.last() === 'saving', 'đang gõ: chưa ghi, báo đang lưu')
  await sleep(60)
  want(JSON.stringify(t.writes) === '[["q1","ab"]]', 'ngừng gõ: ghi đúng một lần, bản cuối')
  want(t.last() === 'saved', 'ghi xong báo đã lưu')
}
{
  const t = setup(10_000)
  t.queue.change('q1', doc(p('một')))
  t.queue.change('q2', doc(p('hai')))
  await t.queue.flush()
  want(JSON.stringify(t.writes) === '[["q1","một"],["q2","hai"]]', 'đổi câu trước khi kịp lưu: mỗi câu đúng nội dung của mình')
  t.queue.change('q1', null)
  await t.queue.flush()
  want(t.writes.at(-1)?.[1] === null, 'xoá hết chữ: gửi lệnh xoá dòng')
}
{
  const t = setup(10_000)
  t.ctl.slow = 30
  t.queue.change('q1', doc(p('cũ')))
  const first = t.queue.flush()
  await sleep(5)
  t.queue.change('q1', doc(p('mới')))
  await Promise.all([first, t.queue.flush()])
  want(t.ctl.maxActive === 1, 'không bao giờ có hai lệnh ghi chạy cùng lúc')
  want(t.writes.at(-1)?.[1] === 'mới', 'gõ trong lúc đang lưu: bản mới ghi sau cùng')
}
{
  const t = setup(10_000)
  t.ctl.fail = true
  t.queue.change('q1', doc(p('giữ')))
  await t.queue.flush()
  want(t.last() === 'error' && t.writes.length === 0, 'lưu lỗi: báo lỗi')
  t.ctl.fail = false
  await t.queue.flush()
  want(t.last() === 'saved' && t.writes[0]?.[1] === 'giữ', 'thử lại: ghi được đúng nội dung đã gõ')
}

want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('Sổ ghi chú: chữ thuần và hàng đợi lưu'))
