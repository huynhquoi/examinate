/**
 * Test `export-results-csv.ts`.
 *
 * Vì sao đáng test: CSV hỏng KHÔNG báo lỗi — nó mở ra trong Excel với chữ sai hoặc
 * cột lệch, và GV sẽ nghĩ app xuất sai điểm rồi gõ lại 30 dòng bằng tay. Hai lỗi cụ
 * thể đã có tiền lệ ở mọi dự án Việt: thiếu BOM (tên thành "Nguyá»…n") và không
 * escape dấu phẩy (lệch hết cột từ dòng đó trở đi).
 *
 * Chạy: npm run verify:results-csv
 */
import {
  buildResultsCsv,
  resultsCsvFileName,
} from '../src/features/teacher/export-results-csv.ts'
import type { AttemptRow } from '../src/features/teacher/attempt-row.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const row = (over: Partial<AttemptRow> = {}): AttemptRow => ({
  id: crypto.randomUUID(),
  token: crypto.randomUUID(),
  status: 'submitted',
  expires_at: '2026-07-31T12:00:00.000Z',
  listening_started_at: null,
  reading_started_at: '2026-07-31T10:00:00.000Z',
  submitted_at: '2026-07-31T11:30:00.000Z',
  raw_listening: null,
  raw_reading: 42,
  total_score: null,
  scaled_listening: null,
  scaled_reading: 210,
  review_unlocked_at: null,
  rejoin_count: 0,
  student: { id: crypto.randomUUID(), full_name: 'Nguyễn Văn A', student_code: 'HS001', class_label: 'TOEIC-01' },
  // Attempt sinh từ link lớp. Fixture để `null` là hình dạng của attempt tạo TRƯỚC
  // khi có link lớp — CSV phải chịu được cả hai, vì DB có cả hai.
  link: null,
  ...over,
})

console.log('\n══ BOM và xuống dòng ══')
{
  const csv = buildResultsCsv([row()])
  want(csv.charCodeAt(0) === 0xfeff, 'bắt đầu bằng BOM U+FEFF (Excel đọc đúng tiếng Việt)',
    `U+${csv.charCodeAt(0).toString(16).toUpperCase()}`)
  want(csv.includes('\r\n'), 'dùng CRLF')
  want(csv.endsWith('\r\n'), 'kết thúc bằng CRLF')
  // ĐỐI CHỨNG: BOM không được lẫn vào giữa file.
  want(csv.slice(1).indexOf('﻿') === -1, 'ĐỐI CHỨNG: chỉ MỘT BOM, ở đầu')
}

console.log('\n══ tiếng Việt giữ nguyên ══')
{
  const csv = buildResultsCsv([row()])
  want(csv.includes('Nguyễn Văn A'), 'tên có dấu giữ nguyên')
  want(csv.includes('Họ tên'), 'header tiếng Việt')
  // Đọc lại như Excel sẽ đọc: decode UTF-8 và bỏ BOM.
  const roundTrip = new TextDecoder('utf-8').decode(new TextEncoder().encode(csv))
  want(roundTrip.includes('Nguyễn Văn A'), 'sống qua vòng encode/decode UTF-8')
}

console.log('\n══ escape RFC 4180 ══')
{
  const csv = buildResultsCsv([
    row({
      student: {
        id: 'x',
        full_name: 'Trần, Thị B',
        student_code: 'HS"002"',
        class_label: 'Lớp A\nca sáng',
      },
    }),
  ])
  want(csv.includes('"Trần, Thị B"'), 'tên có dấu phẩy → bọc nháy kép',
    csv.split('\r\n')[1]?.slice(0, 40))
  want(csv.includes('"HS""002"""'), 'nháy kép bên trong → gấp đôi')
  want(csv.includes('"Lớp A\nca sáng"'), 'xuống dòng trong ô → bọc nháy kép')

  // Số cột phải đúng: đó là thứ dấu phẩy không escape sẽ phá.
  const dataLine = csv.slice(1).split('\r\n')[1]
  const outsideQuotes = dataLine.replace(/"([^"]|"")*"/g, 'X')
  want(outsideQuotes.split(',').length === 10, 'vẫn đúng 10 cột sau khi escape',
    String(outsideQuotes.split(',').length))
}

console.log('\n══ ô rỗng, không phải "null" ══')
{
  const csv = buildResultsCsv([
    row({
      status: 'pending',
      submitted_at: null,
      raw_reading: null,
      scaled_reading: null,
      student: { id: 'x', full_name: 'Lê Văn C', student_code: null, class_label: null },
    }),
  ])
  want(!csv.includes('null'), 'KHÔNG in chuỗi "null" vào ô', csv.split('\r\n')[1])
  want(!csv.includes('undefined'), 'KHÔNG in "undefined"')
  want(csv.includes('Chưa mở link'), 'dịch status sang tiếng Việt')
  const cells = csv.slice(1).split('\r\n')[1].split(',')
  want(cells.length === 10, 'em chưa nộp vẫn đủ 10 cột', String(cells.length))
  want(cells[9] === '', 'cột "Nộp lúc" rỗng', JSON.stringify(cells[9]))
}

console.log('\n══ thời gian đọc được ══')
{
  const csv = buildResultsCsv([row({ submitted_at: '2026-07-31T04:05:00.000Z' })])
  // Định dạng dd/mm/yyyy hh:mm theo giờ máy — KHÔNG phải ISO thô (Excel tự hiểu
  // ISO thành số serial hoặc để nguyên chuỗi, tuỳ locale).
  want(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/.test(csv), 'dạng dd/mm/yyyy hh:mm',
    csv.split('\r\n')[1]?.split(',').pop())
  want(!csv.includes('2026-07-31T'), 'KHÔNG xuất ISO thô')
}

console.log('\n══ tên file ══')
{
  const at = new Date('2026-07-31T10:00:00.000Z')
  want(resultsCsvFileName('TOEIC Test 1', at).endsWith('.csv'), 'đuôi .csv')
  want(/20260731/.test(resultsCsvFileName('x', at)), 'có ngày trong tên (không ghi đè buổi trước)',
    resultsCsvFileName('x', at))
  // Ký tự cấm trong tên file trên Windows/macOS.
  const nasty = resultsCsvFileName('Đề: "A/B" 50%', at)
  want(!/[/\\?%*:|"<>]/.test(nasty), 'bỏ ký tự cấm trong tên file', nasty)
}

console.log('\n══ 30 học sinh ══')
{
  const rows = Array.from({ length: 30 }, (_, i) =>
    row({ student: { id: String(i), full_name: `Học sinh ${i + 1}`, student_code: `HS${i}`, class_label: 'A' } }),
  )
  const lines = buildResultsCsv(rows).trimEnd().split('\r\n')
  want(lines.length === 31, '30 dòng + 1 header', String(lines.length))
  want(lines.every((l) => l.split(',').length === 10), 'mọi dòng đúng 10 cột')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('CSV bảng điểm đúng'))
