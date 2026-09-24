/**
 * Kiểm anon key bị khoá đúng mức — CHẠY ĐƯỢC TRÊN MỌI MÔI TRƯỜNG.
 *
 * Chỉ cần URL + anon key, không cần service_role. Nghĩa là dùng được cho project
 * remote mà không phải đưa secret cho ai.
 *
 *   npm run verify:lockdown            # đọc .env         (local stack)
 *   npm run verify:lockdown:remote     # đọc .env.remote  (project thật)
 *
 * ĐIỂM CỐT LÕI: assert MÃ LỖI cụ thể, không assert "không có dữ liệu".
 *
 * Một bảng rỗng cũng làm anon query trả `[]` — trông y như đang bị chặn. Đó là
 * false negative, và nó nguy hiểm vì project remote mới toanh thì bảng nào cũng
 * rỗng. `42501` (insufficient_privilege) là bằng chứng DƯƠNG: quyền thật sự bị
 * từ chối, độc lập với việc có dữ liệu hay không.
 */
import { readFileSync, existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const DENIED = ['questions', 'question_groups', 'practice_answers', 'score_conversion'] as const
const TEACHER_ONLY = ['exams', 'students'] as const
const PERMISSION_DENIED = '42501'

// ── Đọc env ─────────────────────────────────────────────────────────────────
const envFile = process.argv[2] ?? '.env'
if (!existsSync(envFile)) {
  console.error(`Không thấy ${envFile}. Sao chép từ ${envFile}.example rồi điền.`)
  process.exit(1)
}
const env: Record<string, string> = {}
for (const line of readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY
if (!url || !key) {
  console.error(`${envFile} thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY.`)
  process.exit(1)
}

const isRemote = !/127\.0\.0\.1|localhost/.test(url)
console.log(`\nMôi trường: ${isRemote ? 'REMOTE' : 'LOCAL'}  ·  ${url}\n`)

const anon = createClient(url, key, { auth: { persistSession: false } })

const h = makeHarness()
const check = h.want

// ── 1. Bảng cấm: phải TỪ CHỐI QUYỀN, không phải "rỗng" ──────────────────────
console.log('══ anon trên 4 bảng cấm: phải 42501, KHÔNG được là mảng rỗng ══')
for (const table of DENIED) {
  const { data, error } = await anon.from(table).select('*').limit(1)
  if (error?.code === PERMISSION_DENIED) {
    check(true, `${table.padEnd(17)} SELECT`, '42501 permission denied')
  } else if (!error && (data?.length ?? 0) === 0) {
    // Không fail cứng, nhưng phải nói rõ đây là bằng chứng YẾU.
    check(false, `${table.padEnd(17)} SELECT`, 'trả [] — bảng rỗng hay bị chặn? KHÔNG kết luận được. Cần 42501')
  } else {
    check(false, `${table.padEnd(17)} SELECT`, error ? `lỗi khác: ${error.code}` : `ĐỌC ĐƯỢC ${data?.length} dòng!`)
  }
}

console.log('\n══ anon GHI vào bảng cấm: phải bị từ chối ══')
{
  const { error } = await anon.from('practice_answers').insert({
    attempt_id: crypto.randomUUID(),
    question_id: crypto.randomUUID(),
    selected: 'A',
    is_correct: false,
  })
  check(error?.code === PERMISSION_DENIED, 'practice_answers INSERT', error ? error.code : 'GHI ĐƯỢC!')
}

// ── 2. Bảng của GV: anon chưa đăng nhập cũng không có quyền ─────────────────
console.log('\n══ anon trên 2 bảng GV: cũng phải 42501 (anon có 0 quyền) ══')
for (const table of TEACHER_ONLY) {
  const { data, error } = await anon.from(table).select('*').limit(1)
  check(
    error?.code === PERMISSION_DENIED,
    `${table.padEnd(17)} SELECT`,
    error ? error.code : `trả ${data?.length ?? 0} dòng — cần 42501`,
  )
}

// ── 2b. tags/exam_tags (phase 02): anon KHÔNG grant gì cả, đọc lẫn ghi ──────
// Khác `exams`/`students` (GV đọc được sau đăng nhập) — hai bảng này KHÔNG có
// vai trò nào cho `anon`, kể cả sau này (metadata không nhạy cảm nhưng vẫn
// không grant `anon` — Security Considerations phase 02, migration
// 20260925090000). Học sinh đọc tag qua `practice-hub`/`practice-exam`
// (service_role), không bao giờ qua PostgREST thẳng.
console.log('\n══ anon trên tags/exam_tags: cũng phải 42501 ══')
for (const table of ['tags', 'exam_tags'] as const) {
  const { data, error } = await anon.from(table).select('*').limit(1)
  check(
    error?.code === PERMISSION_DENIED,
    `${table.padEnd(17)} SELECT`,
    error ? error.code : `trả ${data?.length ?? 0} dòng — cần 42501`,
  )
}
{
  const { error } = await anon.from('tags').insert({ name: 'anon không được tạo tag này' })
  check(error?.code === PERMISSION_DENIED, 'tags              INSERT', error ? error.code : 'GHI ĐƯỢC!')
}
{
  const { error } = await anon
    .from('exam_tags')
    .insert({ exam_id: crypto.randomUUID(), tag_id: crypto.randomUUID() })
  check(error?.code === PERMISSION_DENIED, 'exam_tags          INSERT', error ? error.code : 'GHI ĐƯỢC!')
}

// ── 3. Cấu hình Auth ────────────────────────────────────────────────────────
//
// ĐỌC cấu hình, KHÔNG thử tạo tài khoản.
//
// Vì sao không probe bằng POST /auth/v1/signup: Supabase remote validate email
// TRƯỚC khi kiểm signup, và nó chặn cả `.invalid` lẫn `example.com` — phép thử
// trả `email_address_invalid`, không phân biệt được "signup đã tắt" với "email
// bị từ chối". Muốn qua validation thì phải dùng domain thật, mà nếu signup CHƯA
// tắt thì ta vừa tạo một user thật trên project của người khác.
//
// `/auth/v1/settings` không cần auth và trả thẳng `disable_signup`. Xác định,
// không phá gì.
console.log('\n══ cấu hình Auth ══')
{
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
  if (!res.ok) {
    check(false, 'GET /auth/v1/settings', `HTTP ${res.status} — không đọc được cấu hình`)
  } else {
    const s = (await res.json()) as {
      disable_signup?: boolean
      external?: { anonymous_users?: boolean }
    }
    check(
      s.disable_signup === true,
      'đăng ký tự do đã TẮT',
      `disable_signup = ${s.disable_signup}`,
    )
    check(
      s.external?.anonymous_users === false,
      'anonymous sign-in đã TẮT',
      `anonymous_users = ${s.external?.anonymous_users}`,
    )
    if (s.disable_signup !== true) {
      console.log('')
      console.log('  ⚠ BẤT KỲ AI cũng tự tạo được tài khoản trên project này.')
      console.log('    publishable key nằm trong bundle frontend của mọi user → ai cũng gọi')
      console.log('    được endpoint signup. Vi phạm CLAUDE.md §9.')
      console.log('')
      console.log('    `supabase/config.toml` CHỈ áp cho local stack — KHÔNG áp lên remote.')
      console.log('    Sửa tay: Dashboard → Authentication → Sign In / Providers →')
      console.log('             tắt "Allow new users to sign up"')
    }
  }
}

// ── 4. Storage ──────────────────────────────────────────────────────────────
//
// GIỚI HẠN THẬT: với anon key, KHÔNG thể phân biệt "bucket private" với "bucket
// không tồn tại" — cả hai đều trả `[]` và 400. Nên phần này chỉ được phép khẳng
// định "anon không đọc được", KHÔNG được khẳng định "bucket đã private".
// Sự tồn tại của bucket phải kiểm bằng service_role hoặc Dashboard.
console.log('\n══ Storage: anon không đọc được (KHÔNG kết luận bucket đã tồn tại) ══')
{
  const res = await fetch(`${url}/storage/v1/bucket`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  const body = (await res.text()).trim()
  check(body === '[]', 'anon liệt kê bucket', body === '[]' ? 'trả []' : body.slice(0, 90))
}
{
  const res = await fetch(`${url}/storage/v1/object/public/exam-media/probe.mp3`)
  const body = await res.text()
  const bucketMissing = /bucket not found/i.test(body)
  check(res.status >= 400, 'tải file qua /object/public', `HTTP ${res.status}`)
  if (bucketMissing) {
    console.log('        ⓘ Phản hồi là "Bucket not found" — bucket exam-media có thể CHƯA')
    console.log('          được tạo trên môi trường này. Hai phép thử trên vì thế là bằng')
    console.log('          chứng YẾU: chúng đúng cả khi không có bucket nào. Tạo bucket rồi')
    console.log('          kiểm lại bằng service_role.')
  }
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

if (h.failedCount() > 0) console.log('\n  KHÔNG được dùng môi trường này để thi.')
process.exit(h.summary(`anon bị khoá đúng mức trên ${isRemote ? 'REMOTE' : 'LOCAL'}`))
