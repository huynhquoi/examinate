/**
 * Hợp đồng `action` giữa client và Edge Function hai-action của học sinh — GUARD
 * ĐỌC SOURCE, không cần DB.
 *
 * VÌ SAO CẦN: `practice-exam-api.ts` từng gửi `action` trên query string trong khi
 * `practice-exam/index.ts` đọc `body.action` → MỌI lời gọi từ UI trả 400, nhưng
 * `verify:practice-fn` vẫn xanh vì script đó gọi thẳng server, không đi qua client.
 * Lỗi chỉ lộ ra trên prod. Suite này đối chiếu CẢ HAI phía theo từng cặp.
 *
 * Quy ước hiện tại: function học sinh đọc `action` trong BODY; function GV
 * (`edit-exam`, `import-exam`, `score-conversion`) đọc query string — mỗi phía phải
 * khớp phía kia, không bắt hai nhóm dùng chung một kiểu.
 */
import { readFileSync } from 'node:fs'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

type Pair = { fn: string; client: string }

const PAIRS: Pair[] = [
  { fn: 'practice-exam', client: 'src/features/practice/practice-exam-api.ts' },
  { fn: 'practice-history', client: 'src/features/practice/practice-history-api.ts' },
  { fn: 'dictation-history', client: 'src/features/dictation/dictation-history-api.ts' },
]

/** Bỏ comment để một câu mô tả như "`practice-exam?action=detail`" không đánh lừa guard. */
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function checkPair(serverSrc: string, clientSrc: string): string[] {
  const server = stripComments(serverSrc)
  const client = stripComments(clientSrc)
  const problems: string[] = []
  if (!/body\.action/.test(server)) problems.push('server không đọc body.action')
  if (/\?action=/.test(client)) problems.push('client gửi action trên query string')
  if (!/JSON\.stringify\(\{[^}]*\baction\b/.test(client)) problems.push('client không đưa action vào body')
  return problems
}

console.log('\n══ function học sinh: server đọc body.action ↔ client gửi action trong body ══')
for (const { fn, client } of PAIRS) {
  const problems = checkPair(
    readFileSync(`supabase/functions/${fn}/index.ts`, 'utf8'),
    readFileSync(client, 'utf8'),
  )
  want(problems.length === 0, `${fn} ↔ ${client}`, problems.join('; '))
}

console.log('\n══ ĐỐI CHỨNG: guard bắt được đúng lỗi đã lọt lên prod ══')
{
  const server = 'const action = body.action as Action'
  const broken = "fetch(`${BASE}/practice-exam?action=${action}`, { body: JSON.stringify({ identityToken, examId }) })"
  want(checkPair(server, broken).length === 2, 'client để action trên query string → 2 lỗi', checkPair(server, broken).join('; '))
  const fixed = 'fetch(`${BASE}/practice-exam`, { body: JSON.stringify({ identityToken, action, examId }) })'
  want(checkPair(server, fixed).length === 0, 'client để action trong body → sạch')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('hợp đồng action client ↔ Edge Function khớp'))
