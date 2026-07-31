/**
 * Test `parse-student-lines.ts` — cửa dữ liệu NGƯỜI gõ đi vào hệ thống.
 *
 * Vì sao đáng test: một hàng sai ở đây là một học sinh không nhận được link thi.
 * Và dữ liệu vào đây bẩn theo mặc định — dán từ Excel ra là tab, dán từ Zalo ra có
 * khoảng trắng lạ, danh sách lớp luôn có dòng trống ở cuối.
 *
 * Chạy: npm run verify:student-parse
 */
import { parseStudentLines } from '../src/features/teacher/parse-student-lines.ts'
import {
  displayStatus,
  type AttemptStatusInput,
} from '../src/features/teacher/attempt-display-status.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

console.log('\n══ dạng cơ bản ══')
{
  const r = parseStudentLines('Nguyễn Văn A\nTrần Thị B')
  want(r.students.length === 2, 'hai dòng → hai học sinh', String(r.students.length))
  want(r.students[0].fullName === 'Nguyễn Văn A', 'giữ nguyên dấu tiếng Việt', r.students[0].fullName)
  want(r.students[0].studentCode === null, 'không có mã → null (không phải chuỗi rỗng)', String(r.students[0].studentCode))
  want(r.issues.length === 0, 'không có cảnh báo')
}
{
  const r = parseStudentLines('Nguyễn Văn A, HS001, TOEIC-01')
  want(r.students[0].studentCode === 'HS001', 'đọc mã HS', String(r.students[0].studentCode))
  want(r.students[0].classLabel === 'TOEIC-01', 'đọc lớp', String(r.students[0].classLabel))
}
{
  // Dán trực tiếp từ Excel ra là TAB, không phải phẩy.
  const r = parseStudentLines('Nguyễn Văn A\tHS001\tTOEIC-01')
  want(r.students.length === 1 && r.students[0].studentCode === 'HS001', 'TAB cũng là dấu phân cách (dán từ Excel)', JSON.stringify(r.students[0]))
}

console.log('\n══ rác thường gặp khi dán ══')
{
  // Dòng trống ở đầu/giữa/cuối — dán từ Excel luôn có.
  const r = parseStudentLines('\n\nNguyễn Văn A\n\n   \nTrần Thị B\n\n')
  want(r.students.length === 2, 'bỏ dòng trống', String(r.students.length))
  want(r.issues.length === 0, 'dòng trống KHÔNG bị báo lỗi (chỉ gây nhiễu)', JSON.stringify(r.issues))
}
{
  const r = parseStudentLines('  Nguyễn Văn A  ,  HS001  ')
  want(r.students[0].fullName === 'Nguyễn Văn A', 'trim tên', `"${r.students[0].fullName}"`)
  want(r.students[0].studentCode === 'HS001', 'trim mã', `"${r.students[0].studentCode}"`)
}
{
  // Ô mã trống nhưng vẫn có dấu phẩy.
  const r = parseStudentLines('Nguyễn Văn A, , TOEIC-01')
  want(r.students[0].studentCode === null, 'ô trống giữa hai phẩy → null', String(r.students[0].studentCode))
  want(r.students[0].classLabel === 'TOEIC-01', 'vẫn đọc đúng cột lớp', String(r.students[0].classLabel))
}

console.log('\n══ dòng sai → báo đúng số dòng ══')
{
  const r = parseStudentLines('Nguyễn Văn A\n, HS002\nTrần Thị B')
  want(r.students.length === 2, 'hai dòng hợp lệ vẫn vào', String(r.students.length))
  want(r.issues.length === 1, 'một cảnh báo', String(r.issues.length))
  want(r.issues[0].line === 2, 'chỉ đúng dòng 2', String(r.issues[0].line))
  want(/[Tt]hiếu họ tên/.test(r.issues[0].message), 'nói rõ thiếu họ tên', r.issues[0].message)
  // ĐỐI CHỨNG: dòng sai KHÔNG được kéo cả lần dán xuống.
  want(r.students[1].fullName === 'Trần Thị B', 'ĐỐI CHỨNG: dòng sau dòng lỗi vẫn được đọc', r.students[1].fullName)
}
{
  const r = parseStudentLines('A, B, C, D')
  want(r.students.length === 0, 'quá 3 cột → không nhận dòng đó', String(r.students.length))
  want(r.issues.length === 1 && r.issues[0].line === 1, 'báo lỗi đúng dòng 1', JSON.stringify(r.issues))
}

console.log('\n══ trùng tên: cảnh báo, KHÔNG chặn ══')
{
  const r = parseStudentLines('Nguyễn Văn A\nTrần Thị B\nnguyễn văn a')
  // Lớp CÓ THỂ có hai em cùng tên thật — GV là người biết, không phải hàm này.
  want(r.students.length === 3, 'vẫn nhận cả 3 (không tự ý bỏ)', String(r.students.length))
  want(r.issues.length === 1, 'nhưng có cảnh báo', String(r.issues.length))
  want(r.issues[0].line === 3, 'cảnh báo ở dòng 3', String(r.issues[0].line))
  want(/[Tt]rùng tên với dòng 1/.test(r.issues[0].message), 'chỉ ra dòng trùng đầu tiên', r.issues[0].message)
}

console.log('\n══ dán nhầm cả file ══')
{
  const r = parseStudentLines(Array.from({ length: 501 }, (_, i) => `HS ${i}`).join('\n'))
  want(r.students.length === 0, 'quá 500 dòng → không nhận gì', String(r.students.length))
  want(r.issues.length === 1, 'một thông báo duy nhất', String(r.issues.length))
  want(/dán nhầm cả file/.test(r.issues[0].message), 'gợi ý đúng nguyên nhân', r.issues[0].message)
}
{
  // ĐỐI CHỨNG: đúng 500 dòng vẫn nhận — trần không được chặn oan lớp lớn.
  const r = parseStudentLines(Array.from({ length: 500 }, (_, i) => `HS ${i}`).join('\n'))
  want(r.students.length === 500, 'ĐỐI CHỨNG: đúng 500 dòng vẫn nhận đủ', String(r.students.length))
}
{
  const r = parseStudentLines('')
  want(r.students.length === 0 && r.issues.length === 0, 'text rỗng → không có gì, không lỗi')
}

console.log('\n══ quy mô thật: 30 học sinh ══')
{
  const text = Array.from({ length: 30 }, (_, i) => `Học sinh ${i + 1}, HS${String(i + 1).padStart(3, '0')}, TOEIC-01`).join('\n')
  const r = parseStudentLines(text)
  want(r.students.length === 30, 'dán 30 dòng → 30 học sinh', String(r.students.length))
  want(r.issues.length === 0, 'không cảnh báo nào')
  want(
    r.students.every((s) => s.studentCode !== null && s.classLabel === 'TOEIC-01'),
    'mọi hàng đủ mã + lớp',
  )
}

// ── displayStatus: "hết hạn" phải SUY RA, không đọc thẳng `status` ───────────
//
// Cột `status` không tự đổi thành `expired` khi quá `expires_at` — không có ai chạy
// UPDATE, và cron chỉ chấm bài quá hạn ĐÃ bắt đầu. Đọc thẳng `status` thì GV ngồi
// chờ một em không bao giờ vào được nữa.
console.log('\n══ displayStatus ══')
{
  const NOW = new Date('2026-07-31T12:00:00Z').getTime()
  const future = new Date(NOW + 3600_000).toISOString()
  const past = new Date(NOW - 3600_000).toISOString()
  const base = { listening_started_at: null, reading_started_at: null }

  const st = (o: Partial<AttemptStatusInput>) =>
    displayStatus({ status: 'pending', expires_at: future, ...base, ...o }, NOW)

  want(st({}).tone === 'idle', 'pending + còn hạn → chưa mở link', st({}).label)
  want(
    st({ expires_at: past }).tone === 'dead',
    'pending + QUÁ hạn → hết hạn (dù status vẫn là pending)',
    st({ expires_at: past }).label,
  )
  want(st({ status: 'submitted' }).tone === 'done', 'submitted → đã nộp', st({ status: 'submitted' }).label)

  // Đã bắt đầu thì `expires_at` KHÔNG còn cắt — deadline từng section mới cắt.
  const started = st({ status: 'in_progress', expires_at: past, listening_started_at: past })
  want(started.tone === 'live', 'đã bắt đầu + quá expires_at → VẪN đang làm', started.label)
  want(/[Nn]ghe/.test(started.label), 'nói rõ đang ở phần Nghe', started.label)

  const reading = st({ status: 'in_progress', reading_started_at: past, listening_started_at: past })
  want(/[Đđ]ọc/.test(reading.label), 'sang Reading thì nói phần Đọc', reading.label)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('parse-student-lines + displayStatus đúng'))
