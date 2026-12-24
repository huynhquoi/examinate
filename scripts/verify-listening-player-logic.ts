import { barHeights, computePeaks } from '../src/components/listening-player/audio-peaks.ts'
import {
  matchPlayerShortcut,
  nextRate,
  sanitizeRate,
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
  ]
  for (const [code, cmd] of table) want(matchPlayerShortcut(ev(code)) === cmd, `Alt+${code} → ${cmd}`)
  want(matchPlayerShortcut(ev('KeyP', { ctrlKey: true })) === null, 'Alt+Ctrl (AltGr) → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { metaKey: true })) === null, 'Alt+Meta → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { isComposing: true })) === null, 'đang composing → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { repeat: true })) === null, 'giữ phím (repeat) → bỏ qua')
  want(matchPlayerShortcut(ev('KeyP', { altKey: false })) === null, 'không Alt → bỏ qua')
  want(matchPlayerShortcut(ev('KeyD')) === null, 'Alt+D không thuộc bảng')
  want(['KeyA', 'KeyB', 'KeyX'].every((c) => matchPlayerShortcut(ev(c)) === null), 'Alt+A/B/X (lặp A-B đã bỏ) → bỏ qua')
}

console.log('\n══ tốc độ ══')
{
  want(stepRate(1, 1) === 1.25 && stepRate(1, -1) === 0.75, 'nấc tăng/giảm từ 1')
  want(stepRate(1.25, 1) === 1.5 && stepRate(1.5, 1) === 1.5 && stepRate(0.75, -1) === 0.75, 'nấc 1.5 + kẹp hai đầu')
  want(sanitizeRate('abc') === 1 && sanitizeRate('2') === 1 && sanitizeRate(null) === 1, 'giá trị lạ → 1')
  want(sanitizeRate('0.75') === 0.75 && sanitizeRate('1.5') === 1.5, 'giá trị hợp lệ giữ nguyên')
  const cycle = [1, nextRate(1), nextRate(1.25), nextRate(1.5), nextRate(0.75)]
  want(cycle.join(',') === '1,1.25,1.5,0.75,1', `nút tốc độ bấm vòng 1 → 1.25 → 1.5 → 0.75 → 1 (${cycle.join(',')})`)
  want(nextRate(2) === 1, 'tốc độ lạ → về 1')
}

console.log('\n══ sóng âm ══')
{
  const samples = new Float32Array([0.5, -0.5, 1, -1, 0, 0, 0.25, -0.25])
  const peaks = computePeaks(samples, 4)
  want(peaks.join(',') === '0.5,1,0,0.25', `độ to RMS theo từng khúc (${peaks.join(',')})`)
  want(computePeaks(new Float32Array(3), 10).length === 3, 'ít mẫu hơn số khúc → mỗi mẫu một khúc')
  want(computePeaks(new Float32Array(0)).length === 0, 'file rỗng → không có đỉnh')
  const bars = barHeights([0.25, 0.75, 0.5, 1.5], 2)
  want(bars.join(',') === '0.5,1', `gộp về 2 cột (trung bình), chuẩn hoá theo cột to nhất (${bars.join(',')})`)
  want(barHeights([0.5, 1], 4).length === 4, 'nhiều cột hơn số đỉnh → vẫn đủ cột')
  want(barHeights([0, 0, 0], 3).every((v) => v === 0), 'toàn im lặng → mọi cột 0 (không chia cho 0)')
  want(barHeights([], 5).length === 0, 'chưa có đỉnh → không cột')
}

want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('toàn bộ phép thử listening-player đúng'))
