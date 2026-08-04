/**
 * Test `stripXlsxComments` — file .xlsx CÓ comment vẫn đọc được.
 *
 * ─── BUG THẬT ĐÃ XẢY RA ────────────────────────────────────────────────────
 *
 * File mẫu của dự án ghi chú thích hover lên các header khó đoán. GV soạn đề từ file
 * mẫu, lưu bằng editor khác, và editor đó viết quan hệ comment bằng ĐƯỜNG DẪN TUYỆT
 * ĐỐI (`/xl/comments/comment1.xml`) thay vì tương đối (`../comments1.xml`).
 *
 * ExcelJS tra `options.comments[rel.Target]` → MISS → `TypeError: Cannot read
 * properties of undefined (reading 'comments')`, và importer báo "Phải là .xlsx thật".
 * Một đề 200 câu hoàn chỉnh bị từ chối kèm câu chẩn đoán SAI.
 *
 * Bốn thứ file này bảo vệ:
 *   1. Comment kiểu ExcelJS (`../comments1.xml`) → đọc được
 *   2. Comment kiểu editor khác (`/xl/comments/...`) → đọc được
 *   3. ĐỐI CHỨNG: KHÔNG gỡ comment thì đúng file đó NÉM LỖI — phép thử có sức bắt
 *   4. File không có comment → trả về NGUYÊN bytes, không nén lại
 *
 * Chạy: npm run verify:xlsx-comment-strip
 */
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { stripXlsxComments } from './lib/exam-import/strip-xlsx-comments.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

/** Workbook tối thiểu, hai sheet, đủ để ExcelJS mở. */
async function baseWorkbook(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  const s1 = wb.addWorksheet('Groups')
  s1.getRow(1).values = ['group_key', 'part', 'order']
  s1.getRow(2).values = ['G001', 1, 0]
  const s2 = wb.addWorksheet('Questions')
  s2.getRow(1).values = ['group_key', 'question_no']
  s2.getRow(2).values = ['G001', 1]
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer)
}

/**
 * Nhét phần comment vào zip, mô phỏng đúng cách editor khác ghi.
 *
 * `absolute = true` dùng `/xl/comments/comment1.xml` — dạng làm ExcelJS chết.
 * `absolute = false` dùng `../comments1.xml` — dạng chính ExcelJS ghi ra.
 */
async function withComments(bytes: Uint8Array, absolute: boolean): Promise<Uint8Array> {
  const zip = await new JSZip().loadAsync(bytes)
  const target = absolute ? '/xl/comments/comment1.xml' : '../comments1.xml'
  const partPath = absolute ? 'xl/comments/comment1.xml' : 'xl/comments1.xml'

  zip.file(
    partPath,
    '<?xml version="1.0" encoding="UTF-8"?><comments ' +
      'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<authors><author>GV</author></authors><commentList><comment ref="B1" authorId="0">' +
      '<text><t>Ghi chú trên header</t></text></comment></commentList></comments>',
  )
  zip.file('xl/drawings/commentsDrawing1.vml', '<xml><v:shape/></xml>')
  zip.file(
    'xl/worksheets/_rels/sheet1.xml.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships ' +
      'xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      `<Relationship Id="comments" Target="${target}" ` +
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments"/>' +
      '<Relationship Id="anysvml" Target="/xl/drawings/commentsDrawing1.vml" ' +
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing"/>' +
      '</Relationships>',
  )
  return zip.generateAsync({ type: 'uint8array' })
}

/** Mở bằng ExcelJS. Trả tên các sheet, hoặc thông điệp lỗi. */
async function tryOpen(bytes: ArrayBuffer | Uint8Array): Promise<string[] | string> {
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(bytes as never)
    return wb.worksheets.map((w) => w.name)
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

const base = await baseWorkbook()

console.log('\n══ comment kiểu editor khác (đường dẫn TUYỆT ĐỐI) ══')
{
  const bad = await withComments(base, true)

  // 3. ĐỐI CHỨNG TRƯỚC: chứng minh bytes này THẬT SỰ làm ExcelJS chết.
  const raw = await tryOpen(bad)
  check(
    typeof raw === 'string' && raw.includes('comments'),
    'ĐỐI CHỨNG: không gỡ thì ExcelJS NÉM LỖI (phép thử có sức bắt)',
    typeof raw === 'string' ? raw.slice(0, 55) : `mở được: ${raw.join(',')}`,
  )

  // 1 + 2. Gỡ rồi thì mở được.
  const opened = await tryOpen(await stripXlsxComments(JSZip, bad))
  check(Array.isArray(opened), 'gỡ comment → mở được', Array.isArray(opened) ? '' : opened)
  check(
    Array.isArray(opened) && opened.join(',') === 'Groups,Questions',
    'giữ đủ hai sheet, không mất dữ liệu',
    Array.isArray(opened) ? opened.join(',') : '',
  )
}

console.log('\n══ comment kiểu ExcelJS (đường dẫn tương đối) ══')
{
  const ok = await withComments(base, false)
  const opened = await tryOpen(await stripXlsxComments(JSZip, ok))
  check(Array.isArray(opened), 'gỡ comment → vẫn mở được', Array.isArray(opened) ? '' : opened)
}

console.log('\n══ file KHÔNG có comment ══')
{
  const out = await stripXlsxComments(JSZip, base)
  // Trả về chính object đầu vào: đường đi thường không giải nén rồi nén lại.
  check(out === base, 'trả NGUYÊN bytes đầu vào, không nén lại')
  const opened = await tryOpen(out)
  check(Array.isArray(opened), 'và vẫn mở được', Array.isArray(opened) ? '' : opened)
}

console.log('\n══ bytes không phải zip ══')
{
  const junk = new TextEncoder().encode('day khong phai file xlsx')
  const out = await stripXlsxComments(JSZip, junk)
  check(out === junk, 'trả nguyên bytes để ExcelJS tự báo lỗi rõ hơn')
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('gỡ comment .xlsx đúng'))
