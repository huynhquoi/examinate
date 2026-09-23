/**
 * Cưỡng chế dark/light mode (phase 02) không rò vào `/t/:token` — màn thi thật.
 *
 * Bốn phép kiểm, mỗi phép có ĐỐI CHỨNG (regex tự thử trên một chuỗi sai mẫu), cùng
 * phong cách `verify-exam-theme-isolation.ts`:
 *
 *   a. `@custom-variant dark` chứa `:not(.theme-exam-neutral *)` — rào cấu trúc CSS,
 *      độc lập với rào route bên dưới.
 *   b. Tập tên custom property của `.dark` ⊇ tập tên của `:root`, trừ hai token hình
 *      học `--radius`/`--border-width-card` (không đổi theo theme).
 *   c. `public/theme-init.js` (classic, không qua bundler) và
 *      `src/lib/theme/theme-preference-store.ts` cùng chứa key localStorage
 *      `examinate:theme` VÀ cùng luật route `/t/` + `/j/` (Q4, plan.md — cả hai luôn
 *      sáng). Hai file này không share code được (theme-init.js không import TS), nên
 *      DRY ở đây là DRY BẰNG GUARD, không phải bằng import.
 *   d. `index.html` nạp `/theme-init.js` KHÔNG `type="module"`/`defer`/`async`, và
 *      đứng TRƯỚC `/src/main.tsx` — classic script chặn render tới khi chạy xong nên
 *      không nháy màu; module/defer/async sẽ chạy SAU first paint, vô hiệu hoá lý do
 *      file này tồn tại.
 *
 * Chạy: npm run verify:dark-mode-isolation
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ROOT = join(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')

const CSS_PATH = join(SRC, 'index.css')
const HTML_PATH = join(ROOT, 'index.html')
const THEME_INIT_PATH = join(ROOT, 'public', 'theme-init.js')
const STORE_PATH = join(SRC, 'lib', 'theme', 'theme-preference-store.ts')

const css = readFileSync(CSS_PATH, 'utf8')
const html = readFileSync(HTML_PATH, 'utf8')
const themeInit = readFileSync(THEME_INIT_PATH, 'utf8')
const store = readFileSync(STORE_PATH, 'utf8')

/** Trả về THÂN (không kèm `{`/`}`) của khối CSS đầu tiên khớp `selector`, hoặc `null`. */
function cssBlockBody(text: string, selector: string): string | null {
  const openerIdx = text.indexOf(`${selector} {`)
  if (openerIdx === -1) return null
  const braceStart = text.indexOf('{', openerIdx)
  let depth = 0
  for (let i = braceStart; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}') {
      depth--
      if (depth === 0) return text.slice(braceStart + 1, i)
    }
  }
  return null
}

/** Bóc `--tên: giá-trị;` ra map, bỏ comment trước khi bóc. */
function customProps(block: string): Map<string, string> {
  const noComments = block.replace(/\/\*[\s\S]*?\*\//g, '')
  const map = new Map<string, string>()
  for (const m of noComments.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    map.set(m[1], m[2].trim())
  }
  return map
}

// ════════════════════════════════════════════════════════════════════════════════
// a. @custom-variant dark cách ly .theme-exam-neutral
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ a. @custom-variant dark cách ly .theme-exam-neutral ══')

// `[^)]*` không đủ: selector thật có ngoặc LỒNG (`&:is(.dark *)`, `:not(...)`). Khớp
// lazy tới `);` đầu tiên thay vì `)` đầu tiên — an toàn vì CSS selector không có `;`.
const VARIANT_RE = /@custom-variant\s+dark\s*\(([\s\S]*?)\);/
const variantMatch = css.match(VARIANT_RE)
want(variantMatch !== null, 'index.css có khai báo `@custom-variant dark(...)`')
const variantBody = variantMatch?.[1] ?? ''
want(
  variantBody.includes(':not(.theme-exam-neutral *)'),
  '`@custom-variant dark` chứa `:not(.theme-exam-neutral *)`',
  variantBody,
)
want(
  VARIANT_RE.test('@custom-variant dark (&:is(.dark *):not(.theme-exam-neutral *));'),
  'ĐỐI CHỨNG: regex bắt được khai báo hợp lệ (kể cả ngoặc lồng &:is(...))',
)
want(
  !'@custom-variant dark (&:is(.dark *));'.includes(':not(.theme-exam-neutral *)'),
  'ĐỐI CHỨNG: chuỗi mẫu SAI (thiếu :not, bản trước phase 02) không chứa `:not(.theme-exam-neutral *)`',
)

// ════════════════════════════════════════════════════════════════════════════════
// b. .dark khai đủ token của :root, trừ 2 token hình học
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ b. .dark ⊇ :root (trừ --radius, --border-width-card) ══')

const rootBlock = cssBlockBody(css, ':root')
const darkBlock = cssBlockBody(css, '.dark')
want(rootBlock !== null, 'index.css có block `:root { ... }`')
want(darkBlock !== null, 'index.css có block `.dark { ... }`')

const rootProps = rootBlock !== null ? customProps(rootBlock) : new Map<string, string>()
const darkProps = darkBlock !== null ? customProps(darkBlock) : new Map<string, string>()
const GEOMETRIC_TOKENS = new Set(['radius', 'border-width-card'])
const requiredNames = [...rootProps.keys()].filter((k) => !GEOMETRIC_TOKENS.has(k))
const missingInDark = requiredNames.filter((k) => !darkProps.has(k))

want(
  missingInDark.length === 0,
  '.dark khai đủ mọi token :root (trừ --radius, --border-width-card)',
  missingInDark.join(', '),
)
want(rootProps.size >= 15, `ĐỐI CHỨNG: :root đọc được ≥15 property (${rootProps.size})`, String(rootProps.size))
want(darkProps.size >= 15, `ĐỐI CHỨNG: .dark đọc được ≥15 property (${darkProps.size})`, String(darkProps.size))
want(
  rootProps.size - requiredNames.length === 2,
  'ĐỐI CHỨNG: đúng 2 token hình học bị loại khỏi danh sách yêu cầu',
  String(rootProps.size - requiredNames.length),
)

// ════════════════════════════════════════════════════════════════════════════════
// c. theme-init.js và store TS khớp key + luật route /t/ + /j/
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ c. theme-init.js và theme-preference-store.ts khớp key + luật route ══')

want(themeInit.includes('examinate:theme'), 'public/theme-init.js chứa key `examinate:theme`')
want(store.includes('examinate:theme'), 'theme-preference-store.ts chứa key `examinate:theme`')
want(themeInit.includes('/t/'), 'theme-init.js chứa luật route `/t/`')
want(themeInit.includes('/j/'), 'theme-init.js chứa luật route `/j/`')
want(store.includes('/t/'), 'theme-preference-store.ts chứa luật route `/t/`')
want(store.includes('/j/'), 'theme-preference-store.ts chứa luật route `/j/`')
want(
  !'export const unrelated = 1'.includes('examinate:theme'),
  'ĐỐI CHỨNG: chuỗi không liên quan không chứa key `examinate:theme`',
)

// ════════════════════════════════════════════════════════════════════════════════
// d. index.html nạp theme-init.js classic, đứng trước /src/main.tsx
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ d. index.html nạp theme-init.js classic + đứng trước main.tsx ══')

const themeScriptMatch = html.match(/<script[^>]*src="\/theme-init\.js"[^>]*>\s*<\/script>/)
want(themeScriptMatch !== null, 'index.html có thẻ `<script src="/theme-init.js">`')
const themeScriptTag = themeScriptMatch?.[0] ?? ''
want(!/type\s*=\s*"module"/.test(themeScriptTag), 'thẻ theme-init.js KHÔNG có `type="module"`', themeScriptTag)
want(!/\bdefer\b/.test(themeScriptTag), 'thẻ theme-init.js KHÔNG có `defer`', themeScriptTag)
want(!/\basync\b/.test(themeScriptTag), 'thẻ theme-init.js KHÔNG có `async`', themeScriptTag)

const themeIdx = html.indexOf('/theme-init.js')
const mainIdx = html.indexOf('/src/main.tsx')
want(
  themeIdx !== -1 && mainIdx !== -1 && themeIdx < mainIdx,
  'theme-init.js đứng TRƯỚC /src/main.tsx trong index.html',
  `theme=${themeIdx} main=${mainIdx}`,
)

want(
  /type\s*=\s*"module"/.test('<script type="module" src="/theme-init.js"></script>'),
  'ĐỐI CHỨNG: regex module bắt được vi phạm giả (type="module")',
)
want(/\bdefer\b/.test('<script defer src="/theme-init.js"></script>'), 'ĐỐI CHỨNG: regex defer bắt được vi phạm giả')
want(/\basync\b/.test('<script async src="/theme-init.js"></script>'), 'ĐỐI CHỨNG: regex async bắt được vi phạm giả')

const badOrderSample =
  '<script type="module" src="/src/main.tsx"></script><script src="/theme-init.js"></script>'
const badThemeIdx = badOrderSample.indexOf('/theme-init.js')
const badMainIdx = badOrderSample.indexOf('/src/main.tsx')
want(
  !(badThemeIdx !== -1 && badMainIdx !== -1 && badThemeIdx < badMainIdx),
  'ĐỐI CHỨNG: mẫu SAI thứ tự (main trước theme) bị phép kiểm thứ tự từ chối',
)

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('dark/light mode cách ly khỏi /t/:token'))
