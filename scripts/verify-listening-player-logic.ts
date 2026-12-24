import {
  crossedLoopEnd,
  matchPlayerShortcut,
  sanitizeRate,
  setLoopPoint,
  stepRate,
  type ShortcutEventLike,
} from '../src/components/listening-player/player-shortcuts.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ev = (code: string, over: Partial<ShortcutEventLike> = {}): ShortcutEventLike => ({
  code,
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  isComposing: false,
  repeat: false,
  ...over,
})

console.log('\n══ phím tắt ══')
{
  const table: Array<[string, string]> = [
    ['KeyP', 'toggle'],
    ['KeyJ', 'back'],
    ['Comma', 'slower'],
    ['Period', 'faster'],
    ['KeyA', 'setA'],
    ['KeyB', 'setB'],
    ['KeyX', 'clearLoop'],
  ]
  for (const [code, cmd] of table) want(matchPlayerShortcut(ev(code)) === cmd, `Alt+${code} → ${cmd}`)
  want(matchPlayerShortcut(ev('KeyP', { ctrlKey: true })) === null, 'Alt+Ctrl (AltGr) → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { metaKey: true })) === null, 'Alt+Meta → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { isComposing: true })) === null, 'đang composing → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { repeat: true })) === null, 'giữ phím (repeat) → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { altKey: false })) === null, 'không Alt → bỏ qua')
  want(matchPlayerShortcut(ev('KeyD')) === null, 'Alt+D không thuộc bảng')
}

console.log('\n══ tốc độ ══')
{
  want(stepRate(1, 1) === 1.25 && stepRate(1, -1) === 0.75, 'nấc tăng/giảm từ 1')
  want(stepRate(1.25, 1) === 1.25 && stepRate(0.75, -1) === 0.75, 'kẹp hai đầu')
  want(sanitizeRate('abc') === 1 && sanitizeRate('2') === 1 && sanitizeRate(null) === 1, 'giá trị lạ → 1')
  want(sanitizeRate('0.75') === 0.75 && sanitizeRate('1.25') === 1.25, 'giá trị hợp lệ giữ nguyên')
}

console.log('\n══ lặp A-B ══')
{
  want(setLoopPoint({ a: null, b: null }, 'b', 5).b === null, 'B khi chưa có A → bỏ qua')
  want(setLoopPoint({ a: 10, b: null }, 'b', 5).b === null, 'B trước A → bỏ qua')
  want(setLoopPoint({ a: 10, b: null }, 'b', 10.4).b === null, 'B ≤ A+0.5 → bỏ qua')
  const ok = setLoopPoint({ a: 10, b: null }, 'b', 20)
  want(ok.a === 10 && ok.b === 20, 'B hợp lệ')
  const moved = setLoopPoint({ a: 10, b: 20 }, 'a', 19.8)
  want(moved.a === 19.8 && moved.b === null, 'đặt lại A sát B → xoá B')
  const keep = setLoopPoint({ a: 10, b: 20 }, 'a', 12)
  want(keep.a === 12 && keep.b === 20, 'đặt lại A xa B → giữ B')
  const loop = { a: 10, b: 20 }
  want(crossedLoopEnd(19.9, 20.1, loop), 'vượt B theo chiều tiến')
  want(!crossedLoopEnd(25, 21, loop), 'tua lùi → không')
  want(!crossedLoopEnd(21, 22, loop), 'đã ở sau B từ trước → không')
  want(!crossedLoopEnd(5, 6, { a: 10, b: null }), 'chưa có B → không')
}

want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('toàn bộ phép thử listening-player đúng'))
