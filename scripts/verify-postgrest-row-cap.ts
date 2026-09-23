/**
 * Guard đọc SOURCE: không Edge Function nào được truy vấn CẮT NGANG NHIỀU ĐỀ trên
 * một bảng cấp-câu-hỏi mà không phân trang. Hồi quy cho sự cố prod 2026-09-23.
 *
 * ─── BUG ĐÃ XẢY RA ──────────────────────────────────────────────────────────
 *
 * `practice-hub/index.ts` dựng `parts` bằng:
 *
 *     admin.from('questions').select('exam_id, part').in('exam_id', examIds)
 *
 * PostgREST trả TỐI ĐA 1000 hàng và KHÔNG báo rằng nó đã cắt — không lỗi, không
 * header, response vẫn 200. 10 đề x 200 câu = 2000 hàng → 4/10 đề nhận `parts=[]`,
 * học sinh mở ra thấy màn hình chọn part TRỐNG. Mất cả phần Nghe lẫn phần Đọc.
 *
 * Bug sống qua typecheck, lint và toàn bộ `verify:all` vì mọi fixture test đều
 * nhỏ hơn 1000 hàng — trần đó chỉ chạm tới trên dữ liệu thật, sau khi GV nhập tới
 * đề thứ 6. Đúng loại lỗi im lặng mà HANDOFF §6 nói phải có guard thường trực.
 *
 * ─── GUARD NÀY KIỂM GÌ ──────────────────────────────────────────────────────
 *
 * Quét mọi `supabase/functions/**' + '/*.ts`, tìm lời gọi `.from('<bảng cấp câu>')`
 * đi kèm `.in('exam_id', …)` trong CÙNG một chuỗi method-chain. Đó chính xác là
 * hình dạng "một hàng mỗi câu hỏi, nhân theo số đề" — thứ luôn vượt 1000 khi bộ đề
 * lớn lên. Cho qua nếu chain có `.range(` hoặc `.limit(` (phân trang tường minh).
 *
 * `.eq('exam_id', …)` KHÔNG bị chặn: một đề tối đa 200 câu, xa trần.
 *
 * GIỚI HẠN PHẢI BIẾT: guard đọc source là ĐIỀU KIỆN CẦN, không phải đủ. Nó chốt
 * lại đúng một hình dạng đã từng gây hại. Truy vấn nhiều-hàng qua hình dạng khác
 * (vd. `.or()`, hay một bảng mới chưa có trong danh sách dưới) vẫn lọt — thêm tên
 * bảng vào `PER_QUESTION_TABLES` khi schema mở rộng.
 *
 * Chạy: npm run verify:row-cap  (offline, không cần Supabase)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const FUNCTIONS_DIR = join(import.meta.dirname, '..', 'supabase', 'functions')

/**
 * Bảng mà số hàng tỷ lệ với SỐ CÂU HỎI, không phải số đề. Quét nhiều đề trên các
 * bảng này là vượt trần 1000 ngay khi bộ đề đủ lớn (200 câu/đề → 5 đề).
 */
const PER_QUESTION_TABLES = ['questions', 'attempt_answers', 'practice_answers']

/** Bỏ comment trước khi grep — khối comment ở đầu file này sẽ khớp mọi mẫu. */
const stripComments = (code: string): string =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function tsFilesIn(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...tsFilesIn(full))
    else if (entry.endsWith('.ts')) out.push(full)
  }
  return out
}

/**
 * Cắt chuỗi method-chain bắt đầu từ `.from('<table>')` cho tới dấu chấm phẩy hoặc
 * dòng trống — đủ để thấy `.in(`, `.range(`, `.limit(` của CÙNG một truy vấn mà
 * không nuốt sang truy vấn kế tiếp.
 */
function chainsFrom(code: string, table: string): string[] {
  const chains: string[] = []
  const needle = `.from('${table}')`
  let from = 0
  for (;;) {
    const start = code.indexOf(needle, from)
    if (start === -1) return chains
    // Chain kết thúc ở `;` đầu tiên, hoặc 600 ký tự — chain dài hơn thế là code
    // đã khác hẳn hình dạng này và nên được đọc bằng mắt.
    const semi = code.indexOf(';', start)
    const end = semi === -1 ? Math.min(start + 600, code.length) : semi
    chains.push(code.slice(start, end))
    from = start + needle.length
  }
}

const files = tsFilesIn(FUNCTIONS_DIR)
h.want(files.length > 0, 'quét được file .ts trong supabase/functions', `${files.length} file`)

let offenders = 0
for (const file of files) {
  const code = stripComments(readFileSync(file, 'utf8'))
  const rel = file.slice(file.indexOf('supabase/functions'))

  for (const table of PER_QUESTION_TABLES) {
    for (const chain of chainsFrom(code, table)) {
      const crossesExams = /\.in\(\s*['"]exam_id['"]/.test(chain)
      if (!crossesExams) continue
      const paginated = /\.range\(|\.limit\(/.test(chain)
      if (paginated) continue
      offenders++
      h.want(
        false,
        `${rel}: .from('${table}') + .in('exam_id') KHÔNG phân trang — sẽ bị PostgREST cắt ở 1000 hàng`,
        chain.replace(/\s+/g, ' ').slice(0, 120),
      )
    }
  }
}

h.want(offenders === 0, 'không Edge Function nào quét bảng cấp-câu-hỏi qua nhiều đề mà không phân trang')

/**
 * ĐỐI CHỨNG: guard phải THẤY được hình dạng nó đi tìm. Không có phép thử này thì
 * một lỗi trong `chainsFrom`/regex làm mọi thứ PASS vì lý do sai — đúng cái bẫy
 * "suite luôn-xanh" ở HANDOFF §6.
 */
const BAIT = `
  const x = admin.from('questions').select('exam_id, part').in('exam_id', examIds)
`
h.want(
  chainsFrom(BAIT, 'questions').some((c) => /\.in\(\s*['"]exam_id['"]/.test(c)),
  'ĐỐI CHỨNG: guard nhận diện được đúng hình dạng code đã gây sự cố',
)
h.want(
  !chainsFrom(
    `const y = admin.from('questions').select('part').eq('exam_id', id)`,
    'questions',
  ).some((c) => /\.in\(\s*['"]exam_id['"]/.test(c)),
  'ĐỐI CHỨNG: .eq(exam_id) một đề KHÔNG bị báo nhầm',
)

h.want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('không truy vấn nào chạm trần 1000 hàng của PostgREST'))
