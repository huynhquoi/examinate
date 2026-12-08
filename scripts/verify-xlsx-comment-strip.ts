import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { stripXlsxComments } from './lib/exam-import/strip-xlsx-comments.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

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

  const raw = await tryOpen(bad)
  check(
    typeof raw === 'string' && raw.includes('comments'),
    'ĐỐI CHỨNG: không gỡ thì ExcelJS NÉM LỖI (phép thử có sức bắt)',
    typeof raw === 'string' ? raw.slice(0, 55) : `mở được: ${raw.join(',')}`,
  )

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
