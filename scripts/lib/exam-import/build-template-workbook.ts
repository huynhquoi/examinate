/**
 * Dựng workbook mẫu: header + dữ liệu MẪU + sheet hướng dẫn.
 *
 * ─── VÌ SAO NHẬN `ExcelJS` LÀM THAM SỐ ──────────────────────────────────────
 *
 * Cùng hàm này chạy ở hai nơi: script CLI (`npm run gen:template`, import `'exceljs'`)
 * và Edge Function của trang Nhập đề (Deno, import `'npm:exceljs@4'`). Hai specifier
 * khác nhau cho cùng một thư viện, nên module này KHÔNG tự import — caller đưa vào.
 *
 * Kết quả: một nguồn sự thật cho file mẫu. Header sinh từ cùng hằng số mà
 * `parse-workbook.ts` dùng để kiểm, nên file mẫu KHÔNG THỂ lệch header.
 *
 * ─── VÌ SAO CÓ DỮ LIỆU MẪU, KHÔNG CHỈ HEADER ───────────────────────────────
 *
 * File chỉ có header thì GV phải đoán: `order` đếm từ 0 hay 1? passage viết vào đâu?
 * Part 2 để trống `opt_d` nghĩa là xoá nội dung hay xoá ô? Ba dòng mẫu trả lời hết,
 * và validator sẽ từ chối chúng ngay (chưa đủ 200 câu) nên không ai lỡ import file mẫu.
 */
import { PART_NUMBERS, PART_SPEC } from '../../../src/lib/toeic-constants.ts'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './parse-workbook.ts'

/** Chỉ phần API của ExcelJS mà file này dùng. Hẹp để caller không phải khớp cả type. */
type ExcelJSLike = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new (): any
}

/**
 * Dòng mẫu — CỐ Ý không đủ 200 câu.
 *
 * Đủ để chỉ ra mọi thứ khó đoán: group một câu (Part 5) so với group nhiều câu
 * (Part 6), passage viết vào cột nào, Part 2 để trống `opt_d`, `answer_check` nhập
 * lại. Không đủ để import — validator chặn ngay, nên không ai lỡ nhập file mẫu vào DB.
 */
const SAMPLE_GROUPS: (string | number | null)[][] = [
  // group_key, part, order, audio_file, image_file, passage_1..3, transcript
  ['G001', 2, 0, 'p2-q7.mp3', null, null, null, null, 'Man: Where did you put the report?'],
  ['G002', 5, 0, null, null, null, null, null, null],
  ['G003', 5, 1, null, null, null, null, null, null],
  [
    'G004', 6, 0, null, null,
    'To: All staff\nSubject: Office closure\n\nThe main office will be closed on Monday for maintenance. ' +
      'Please plan to work remotely.',
    null, null, null,
  ],
]

const SAMPLE_QUESTIONS: (string | number | null)[][] = [
  // group_key, question_no, question_text, opt_a..d, answer, answer_check, explanation
  ['G001', 7, 'Mark your answer on your answer sheet.', null, null, null, null, 'B', 'B', null],
  [
    'G002', 101, 'The report ______ by the committee last Friday.',
    'reviewed', 'was reviewed', 'reviewing', 'has reviewed', 'B', 'B',
    'Bị động quá khứ: chủ ngữ "report" nhận hành động.',
  ],
  [
    'G003', 102, 'Please submit the form ______ Friday.',
    'until', 'by', 'since', 'during', 'B', 'B',
    '"by" chỉ hạn cuối; "until" chỉ khoảng thời gian liên tục.',
  ],
  [
    'G004', 131, 'The office will be ______ on Monday.',
    'close', 'closed', 'closing', 'closure', 'B', 'B', null,
  ],
]

/** Ghi chú dán vào ô header, để GV hover là thấy — không phải mở file hướng dẫn. */
const HEADER_NOTES: Record<string, string> = {
  order:
    'Thứ tự group TRONG một part, đếm từ 0. Không trùng trong cùng part.\n\n' +
    'Đây là thứ quyết định thứ tự học sinh thấy câu hỏi.',
  audio_file:
    'Tên file, KHÔNG phải đường dẫn. MỖI GROUP MỘT FILE RIÊNG — Part 1/2 là một file cho ' +
    'một câu, Part 3/4 là một file cho một đoạn hội thoại (3 câu).\n\n' +
    'Khoảng nghỉ để trả lời nằm TRONG file: cắt bao gồm cả đoạn im lặng, đúng như băng gốc.\n\n' +
    'Chỉ Part 1–4. Dùng lại cùng một file ở hai group là lỗi.',
  passage_1:
    'Part 6 luôn có passage. Part 7 có passage HOẶC ảnh.\n\n' +
    'Điền tuần tự: passage_2 chỉ dùng khi Part 7 có double passage. Không được để trống ' +
    'passage_1 mà điền passage_2.',
  opt_d: 'ĐỂ TRỐNG với Part 2 — part đó chỉ có 3 đáp án A/B/C.',
  answer_check:
    'Nhập đáp án LẦN 2, ĐỘC LẬP — đừng copy từ cột answer.\n\n' +
    'Đây là biện pháp DUY NHẤT bắt được lỗi sai đáp án. Validator đếm được số câu ' +
    'và format, nhưng một ô ghi B trong khi đúng là C thì nó thấy hoàn toàn hợp lệ, ' +
    'và đề hỏng một cách im lặng.',
}

export function buildTemplateWorkbook(ExcelJS: ExcelJSLike) {
  const wb = new ExcelJS()
  wb.creator = 'examinate'

  const styleHeader = (sheet: ReturnType<typeof wb.addWorksheet>, headers: readonly string[]) => {
    const row = sheet.getRow(1)
    headers.forEach((hdr: string, i: number) => {
      const cell = row.getCell(i + 1)
      cell.value = hdr
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
      cell.alignment = { vertical: 'middle' }
      sheet.getColumn(i + 1).width = Math.max(14, hdr.length + 4)
      if (HEADER_NOTES[hdr]) cell.note = HEADER_NOTES[hdr]
    })
    row.height = 22
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
  }

  // ── Sheet Groups ──────────────────────────────────────────────────────────
  const groups = wb.addWorksheet('Groups')
  styleHeader(groups, GROUPS_HEADER)
  for (const col of [6, 7, 8, 9]) groups.getColumn(col).width = 40
  SAMPLE_GROUPS.forEach((r, i) => {
    const row = groups.getRow(i + 2)
    row.values = r
    row.alignment = { vertical: 'top', wrapText: true }
  })

  // ── Sheet Questions ───────────────────────────────────────────────────────
  const questions = wb.addWorksheet('Questions')
  styleHeader(questions, QUESTIONS_HEADER)
  questions.getColumn(3).width = 44
  questions.getColumn(10).width = 44
  // `answer_check` tô đỏ — cột dễ bị bỏ qua nhất mà lại quan trọng nhất.
  questions.getRow(1).getCell(9).fill = {
    type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' },
  }
  SAMPLE_QUESTIONS.forEach((r, i) => {
    const row = questions.getRow(i + 2)
    row.values = r
    row.alignment = { vertical: 'top', wrapText: true }
  })

  // ── Sheet Hướng dẫn ───────────────────────────────────────────────────────
  const guide = wb.addWorksheet('Hướng dẫn')
  for (const [col, width] of [[1, 10], [2, 12], [3, 12], [4, 12], [5, 14], [6, 30]]) {
    guide.getColumn(col).width = width
  }

  const rows: (string | number)[][] = [
    ['Hằng số TOEIC — validator đối chiếu theo bảng này'],
    [],
    ['Part', 'Câu', 'Số câu', 'Options', 'Số group', 'Media BẮT BUỘC'],
  ]
  for (const part of PART_NUMBERS) {
    const s = PART_SPEC[part]
    // Ảnh KHÔNG bắt buộc ở đâu ngoài Part 1, nhưng ĐƯỢC PHÉP ở mọi part — nói rõ
    // cả hai, bằng không GV tưởng Part 3/4 không được đính graphic.
    const media =
      [s.needsAudio ? 'audio' : null, s.needsImage ? 'ảnh' : null].filter(Boolean).join(' + ') ||
      '—'
    rows.push([part, `${s.from}–${s.to}`, s.count, s.options, s.groups ?? 'thay đổi', media])
  }
  rows.push(
    [],
    ['LƯU Ý'],
    ['1.', 'Bốn dòng mẫu ở hai sheet kia là VÍ DỤ — xoá đi rồi nhập đề thật.'],
    ['2.', 'Part 2 chỉ có 3 đáp án: opt_d phải để TRỐNG, answer chỉ A/B/C.'],
    ['3.', 'Part 1 và 2 hầu như không có text trên giấy — nội dung nằm trong audio.'],
    ['4.', 'Mỗi group Listening MỘT file audio riêng: Part 1/2 = 1 câu/file, Part 3/4 = 3 câu/file.'],
    ['', 'Khoảng nghỉ để trả lời nằm trong chính file — cắt kèm đoạn im lặng.'],
    ['5.', 'answer_check: nhập lần 2 độc lập. Đừng copy từ answer.'],
    ['6.', 'Part 6/7 nên crop thành ảnh — layout email/form/bảng mang nghĩa, OCR ra text là mất.'],
    ['', 'Có image_file thì passage để TRỐNG được, và ngược lại. Cần một trong hai.'],
    ['7.', 'Chỗ nào không đọc rõ thì để TRỐNG, đừng suy đoán.'],
    [],
    ['ẢNH ĐƯỢC PHÉP Ở MỌI PART'],
    ['', 'Cột "Media BẮT BUỘC" chỉ nói thứ KHÔNG THỂ THIẾU. Ảnh thì thêm ở đâu cũng được:'],
    ['', 'Part 3/4 mấy câu cuối có graphic ("Look at the graphic"), Part 6/7 crop cả đoạn đọc.'],
    ['', 'Ảnh gắn theo GROUP, nên ở Part 3/4 nó dùng chung cho cả 3 câu của group đó.'],
    ['', 'Ngược lại, audio CHỈ được ở Part 1–4 — nó quyết định timeline bài nghe.'],
    [],
    ['ĐỀ CÓ AUDIO/ẢNH'],
    ['', 'Web: Đề thi → Nhập đề — chọn .xlsx rồi chọn cả thư mục media, upload luôn.'],
    ['', 'Dòng lệnh: npm run import:exam -- de.xlsx --media <thư mục> --title "..."'],
  )
  rows.forEach((r, i) => (guide.getRow(i + 1).values = r))
  guide.getRow(1).font = { bold: true, size: 13 }
  guide.getRow(3).font = { bold: true }
  guide.getRow(rows.findIndex((r) => r[0] === 'LƯU Ý') + 1).font = { bold: true }
  guide.getRow(rows.findIndex((r) => r[0] === 'ĐỀ CÓ AUDIO/ẢNH') + 1).font = { bold: true }

  return wb
}
