/**
 * Guard đọc SOURCE cho những bug mà chỉ browser thật mới thấy — finding H11.
 *
 * ─── VÌ SAO CẦN LOẠI GUARD NÀY ──────────────────────────────────────────────
 *
 * Bug treo màn hình ở phase 05 sống qua typecheck, lint và 13 suite: `TakeExam`
 * ghép ref "chạy một lần" với cờ `alive` huỷ ở cleanup. StrictMode tháo effect lần
 * đầu → `alive = false`; lần chạy thứ hai bị ref chặn nên không bắn request mới →
 * request DUY NHẤT đang bay bị bỏ kết quả, màn hình treo ở "Đang tải đề…" VĨNH VIỄN.
 *
 * Bug beacon-CORS cùng loại "im lặng" đã có guard (`verify:sync-answers-guards`).
 * Bug này thì chưa: refactor sau đưa lại cờ đó là treo y như cũ, `verify:all` vẫn
 * xanh. Script browser nằm ở thư mục tạm nên không chạy trong `verify:all`.
 *
 * GIỚI HẠN PHẢI BIẾT: guard đọc source là ĐIỀU KIỆN CẦN, không phải điều kiện đủ.
 * Nó chốt lại đúng một hình dạng code đã từng gây hại, không chứng minh màn hình
 * render được. Việc đó vẫn phải chạy browser thật (HANDOFF §6).
 *
 * Chạy: npm run verify:client-guards
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const SRC = join(import.meta.dirname, '..', 'src')

/** Bỏ comment: comment giải thích "CỐ Ý KHÔNG dùng cờ alive" sẽ khớp mọi grep. */
const readCode = (...parts: string[]): string =>
  readFileSync(join(SRC, ...parts), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')

/**
 * Cắt ra thân của lời gọi hàm chứa `needle`, bằng cách đếm ngoặc từ `opener`.
 * Trả `null` khi không tìm thấy — caller PHẢI coi đó là FAIL, không phải "sạch".
 */
function callBlockContaining(code: string, opener: string, needle: string): string | null {
  let from = 0
  for (;;) {
    const start = code.indexOf(opener, from)
    if (start === -1) return null
    let depth = 0
    let i = start + opener.length - 1
    for (; i < code.length; i++) {
      if (code[i] === '(') depth++
      else if (code[i] === ')') {
        depth--
        if (depth === 0) break
      }
    }
    const block = code.slice(start, i + 1)
    if (block.includes(needle)) return block
    from = start + 1
  }
}

// ── H11: effect gọi `startAttempt` KHÔNG được có cleanup huỷ kết quả ─────────
console.log('\n══ take-exam.tsx: StrictMode ══')
{
  const code = readCode('routes', 'take-exam.tsx')
  const effect = callBlockContaining(code, 'useEffect(', 'startAttempt(')

  want(effect !== null, 'tìm được effect gọi startAttempt (nếu FAIL: file đã đổi cấu trúc)')

  if (effect !== null) {
    // ĐỐI CHỨNG trước: đang đọc đúng effect có cổng chống-lặp. Không có câu này thì
    // hai phép thử dưới đây pass trên một chuỗi rỗng.
    want(
      /Ref\.current/.test(effect),
      'ĐỐI CHỨNG: effect có cổng ref chống bắn hai lần',
      effect.slice(0, 80).replace(/\s+/g, ' '),
    )

    want(
      !/return\s*\(\s*\)\s*=>/.test(effect),
      'effect KHÔNG trả về cleanup (ghép cleanup với ref chống-lặp = treo màn hình)',
      /return\s*\(\s*\)\s*=>[\s\S]{0,60}/.exec(effect)?.[0].replace(/\s+/g, ' ') ?? '',
    )
    want(
      !/\blet\s+\w+\s*=\s*true\b/.test(effect),
      'effect KHÔNG có cờ boolean cục bộ (đó là hình dạng của cờ `alive` đã gây bug)',
      /\blet\s+\w+\s*=\s*true\b/.exec(effect)?.[0] ?? '',
    )
  }
}

// ── ĐỐI CHỨNG cho chính bộ cắt khối ─────────────────────────────────────────
//
// `callBlockContaining` sai một chỗ là mọi phép thử trên "sạch" vì lý do sai. Cho
// nó một đầu vào có cleanup thật và xác nhận nó THẤY.
console.log('\n══ tự kiểm bộ cắt khối ══')
{
  const fake = `
    useEffect(() => {
      let alive = true
      startAttempt(token).then((r) => { if (alive) setResult(r) })
      return () => { alive = false }
    }, [token])
  `
  const block = callBlockContaining(fake, 'useEffect(', 'startAttempt(')
  want(block !== null, 'cắt được khối từ mẫu giả')
  want(block !== null && /return\s*\(\s*\)\s*=>/.test(block), 'THẤY cleanup trong mẫu giả')
  want(block !== null && /\blet\s+\w+\s*=\s*true\b/.test(block), 'THẤY cờ boolean trong mẫu giả')

  // Và không nhặt sai effect khi file có nhiều effect.
  const two = `
    useEffect(() => { document.title = 'x' }, [])
    useEffect(() => { startAttempt(token) }, [token])
  `
  const picked = callBlockContaining(two, 'useEffect(', 'startAttempt(')
  want(picked !== null && !picked.includes('document.title'), 'chọn ĐÚNG effect trong file nhiều effect')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('guard hồi quy phía client đúng'))
