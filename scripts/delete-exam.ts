/**
 * Xoá một đề: media trong bucket + mọi hàng trong DB — finding M21.
 *
 *   npx tsx scripts/delete-exam.ts <exam_id> [--remote] [--yes]
 *   npx tsx scripts/delete-exam.ts --list [--remote]
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * `import-exam.ts` sinh `exam_id` mới mỗi lần chạy. Import lại một đề vừa sửa
 * KHÔNG ghi đè bản cũ — nó tạo bản thứ hai. Đề sai cũ + media của nó nằm lại mãi,
 * và trang GV thì hiện cả hai với cùng cái tên. Không có đường dọn nào ngoài mở
 * Studio bấm tay, mà bấm tay thì không ai dọn bucket.
 *
 * ─── ĐỀ CÓ LƯỢT THI THÌ KHÔNG XOÁ ĐƯỢC ──────────────────────────────────────
 *
 * `exam_attempts.exam_id` là `on delete restrict` (§4: "xoá đề mà mất điểm học
 * sinh là không chấp nhận được"). Script này KHÔNG lách ràng buộc đó — nó kiểm
 * trước để nói cho GV biết lý do bằng tiếng Việt, thay vì để Postgres trả 23503.
 *
 * `exam_links.exam_id` cũng là `restrict` (migration `20260805170000`) nhưng KHÔNG
 * phải rào chặn: link không mang dữ liệu học sinh, nên script xoá chúng tường minh
 * ngay trước khi xoá đề. Bỏ bước đó thì đề có link sẽ chết ở câu delete cuối — SAU
 * khi media đã bị xoá, tức là dừng ở đúng chỗ không hoàn tác được.
 *
 * Chạy bằng service_role → CHỈ chạy local trên máy GV.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { BUCKET, deleteUploaded } from './lib/exam-import/upload-media.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { readRemoteServiceEnv } from './lib/remote-service-env.ts'

const args = process.argv.slice(2)
const useRemote = args.includes('--remote')
const skipPrompt = args.includes('--yes')
const wantList = args.includes('--list')
const examId = args.find((a) => /^[0-9a-f-]{36}$/i.test(a))

const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const supabase = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function listExams(client: SupabaseClient): Promise<void> {
  const { data, error } = await client
    .from('exams')
    .select('id, title, is_published, created_at')
    .order('created_at', { ascending: false })
  if (error) {
    console.error(`✗ Không đọc được danh sách đề: ${error.message}`)
    process.exit(1)
  }
  console.log(`\n${data?.length ?? 0} đề trên ${useRemote ? 'REMOTE' : 'LOCAL'}:\n`)
  for (const e of data ?? []) {
    const { count } = await client
      .from('exam_attempts').select('*', { count: 'exact', head: true }).eq('exam_id', e.id)
    console.log(`  ${e.id}  ${e.is_published ? '●' : '○'} ${e.title}  (${count ?? 0} lượt thi)`)
  }
  console.log('\n  ● đang mở · ○ đã rút\n')
}

if (wantList) {
  await listExams(supabase)
  process.exit(0)
}

if (!examId) {
  console.error('Dùng: npx tsx scripts/delete-exam.ts <exam_id> [--remote] [--yes]')
  console.error('      npx tsx scripts/delete-exam.ts --list [--remote]')
  process.exit(1)
}

// ── Đề tồn tại và có bao nhiêu thứ dính vào ─────────────────────────────────
const { data: exam, error: examError } = await supabase
  .from('exams').select('id, title').eq('id', examId).maybeSingle()
if (examError) {
  console.error(`✗ Không đọc được đề: ${examError.message}`)
  process.exit(1)
}
if (!exam) {
  console.error(`✗ Không có đề nào với id ${examId}`)
  process.exit(1)
}

const countFor = async (table: string): Promise<number> => {
  const { count } = await supabase
    .from(table).select('*', { count: 'exact', head: true }).eq('exam_id', examId)
  return count ?? 0
}
const [attempts, groups, questions, links, practiceAttempts] = await Promise.all([
  countFor('exam_attempts'), countFor('question_groups'), countFor('questions'),
  countFor('exam_links'), countFor('practice_attempts'),
])

console.log(`\n→ ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl}`)
console.log(`  Đề: ${exam.title}`)
console.log(
  `  ${groups} group · ${questions} câu · ${attempts} lượt thi · ${links} link lớp · ` +
    `${practiceAttempts} lượt luyện tập`,
)

if (attempts > 0) {
  console.error(
    `\n✗ Đề này có ${attempts} lượt thi nên KHÔNG xoá được — điểm học sinh đi theo đề.\n` +
      '  Muốn ẩn đề: đặt is_published = false (token cũ thành vô dụng ngay).\n' +
      '  Thật sự cần xoá: xoá từng lượt thi trước, ở trang GV hoặc Studio.\n',
  )
  process.exit(1)
}

// `practice_attempts.exam_id` cũng là `on delete restrict` (phase 01 chế độ luyện
// tập) — cùng lý do exam_attempts: xoá đề mà mất lịch sử luyện tập là không cần
// thiết phải chấp nhận, và FK sẽ chặn ở câu delete cuối nếu bỏ qua kiểm tra này.
if (practiceAttempts > 0) {
  console.error(
    `\n✗ Đề này có ${practiceAttempts} lượt luyện tập nên KHÔNG xoá được (FK restrict).\n` +
      '  Muốn ẩn đề: đặt is_published = false hoặc practice_enabled = false.\n' +
      '  Thật sự cần xoá: xoá từng lượt luyện tập trước, ở Studio.\n',
  )
  process.exit(1)
}

// ── Xác nhận ───────────────────────────────────────────────────────────────
if (!skipPrompt) {
  process.stdout.write(`\nXoá hẳn đề này? Gõ "xoa" để xác nhận: `)
  const answer = await new Promise<string>((resolve) => {
    process.stdin.once('data', (d) => resolve(d.toString().trim()))
  })
  if (answer !== 'xoa') {
    console.log('  Bỏ qua, không xoá gì.\n')
    process.exit(0)
  }
}

// ── Media trước, DB sau ────────────────────────────────────────────────────
//
// Thứ tự có chủ đích: mất hàng `exams` thì không còn gì trỏ tới thư mục media, và
// file rác trong bucket private không có ai truy vết được. Ngược lại, xoá media
// xong mà DB lỗi thì đề còn đó và chạy `import:exam` lại là ghi đè được media.
console.log('\n→ Xoá media')
const { data: files } = await supabase.storage.from(BUCKET).list(examId)
const paths = (files ?? []).map((f) => `${examId}/${f.name}`)
if (paths.length === 0) {
  console.log('  (không có file nào)')
} else {
  const cleanup = await deleteUploaded(supabase, paths)
  console.log(`  ✓ xoá ${cleanup.removed}/${paths.length} file`)
  if (cleanup.failedPaths.length > 0) {
    console.error(`  ⚠ ${cleanup.failedPaths.length} file KHÔNG xoá được:`)
    for (const p of cleanup.failedPaths) console.error(`      ${p}`)
    console.error(`    Storage nói: ${cleanup.message ?? '(không có thông điệp)'}`)
    console.error('  DỪNG — chưa xoá DB, để còn truy vết được đống rác trên.\n')
    process.exit(1)
  }
}

// `exam_links` KHÔNG cascade: `exam_links.exam_id` là `on delete restrict`, cùng lý
// do như `exam_attempts` — xoá đề mà mất dấu vết link đã phát là không chấp nhận được.
// Nên phải xoá tường minh, và phải xoá TRƯỚC `exams`.
//
// An toàn ở đây vì đã chặn `attempts > 0` phía trên: link còn attempt thì FK
// `exam_attempts.link_id` chặn, và trường hợp đó không tới được dòng này.
if (links > 0) {
  console.log(`→ Xoá ${links} link lớp`)
  const { error: linkError } = await supabase.from('exam_links').delete().eq('exam_id', examId)
  if (linkError) {
    console.error(`\n✗ Xoá link thất bại: ${linkError.message}`)
    console.error('  DỪNG — chưa xoá đề. Media đã xoá, chạy lại import:exam để ghi đè.\n')
    process.exit(1)
  }
}

// `question_groups` (kèm audio) và `questions` đi theo cascade của `exams`.
console.log('→ Xoá DB')
const { error: deleteError } = await supabase.from('exams').delete().eq('id', examId)
if (deleteError) {
  console.error(`\n✗ Xoá DB thất bại: ${deleteError.message}`)
  console.error('  Media đã xoá. Chạy lại `import:exam` để nạp lại đề này.\n')
  process.exit(1)
}
console.log(`  ✓ đã xoá đề, ${groups} group, ${questions} câu\n`)
