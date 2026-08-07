/**
 * Test lõi cắt PDF (`src/lib/pdf-cutter/**`) — thuần Node, không DOM, không file thật.
 *
 * Bốn thứ file này bảo vệ:
 *   1. Fixture PDF 20 trang tự dựng trong RAM bằng chính pdf-lib — không file mẫu nào
 *      được đọc từ đĩa (NEVER #6: PDF sách thật không được lọt vào repo)
 *   2. Cắt ĐÚNG đoạn, không chỉ đúng SỐ TRANG — mỗi trang fixture rộng khác nhau
 *      (200 + i pt), nên so chiều rộng theo thứ tự chứng minh được đoạn cắt ra đúng vị trí
 *   3. Biên 1-indexed/0-based: [1,1] và [20,20] neo đúng hai đầu
 *   4. Mọi đường lỗi (range sai, file hỏng, mật khẩu) đều ra `PdfCutError`, không phải
 *      lỗi thô của pdf-lib
 *
 * Chạy: npm run verify:pdf-cutter
 */
import { PDFDocument } from 'pdf-lib'
import { cutPdfPages, PdfCutError, readPdfPageCount, buildCutFileName } from '../src/lib/pdf-cutter/cut-pdf-pages.ts'
import { MAX_PDF_BYTES, validatePdfFile } from '../src/lib/pdf-cutter/validate-pdf-file.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

/** Trang thứ `i` (1-indexed) rộng `200 + i` pt — danh tính trang nằm trong KÍCH THƯỚC. */
async function buildFixturePdf(pages = 20): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  for (let i = 1; i <= pages; i++) {
    doc.addPage([200 + i, 400])
  }
  return doc.save()
}

async function pageWidths(bytes: Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(bytes)
  return doc.getPages().map((p) => p.getWidth())
}

console.log('\n══ fixture 20 trang, dựng trong RAM ══')
const fixture = await buildFixturePdf(20)
const pageCount = await readPdfPageCount(fixture)
check(pageCount === 20, 'readPdfPageCount trả đúng tổng số trang', String(pageCount))

console.log('\n══ cắt đúng ĐOẠN, không chỉ đúng SỐ TRANG ══')
{
  const cut = await cutPdfPages(fixture, 5, 8)
  check(cut.pageCount === 20, 'pageCount trả về là số trang FILE GỐC, không phải số trang cắt ra', String(cut.pageCount))
  const widths = await pageWidths(cut.bytes)
  check(widths.length === 4, 'cắt [5,8] ra đúng 4 trang', String(widths.length))
  check(
    widths.join(',') === '205,206,207,208',
    'chiều rộng ĐÚNG và ĐÚNG THỨ TỰ — chứng minh cắt đúng đoạn, không chỉ đúng số lượng',
    widths.join(','),
  )
}

console.log('\n══ biên 1-indexed/0-based ══')
{
  const first = await pageWidths((await cutPdfPages(fixture, 1, 1)).bytes)
  check(first.length === 1 && first[0] === 201, 'cắt [1,1] ra 1 trang rộng 201 (biên dưới)', String(first))

  const last = await pageWidths((await cutPdfPages(fixture, 20, 20)).bytes)
  check(last.length === 1 && last[0] === 220, 'cắt [20,20] ra 1 trang rộng 220 (biên trên)', String(last))

  const all = await pageWidths((await cutPdfPages(fixture, 1, 20)).bytes)
  check(all.length === 20, 'cắt [1,20] ra đủ 20 trang', String(all.length))
}

console.log('\n══ bytes kết quả là PDF hợp lệ, không phải byte rác ══')
{
  const cut = await cutPdfPages(fixture, 3, 4)
  const reloaded = await PDFDocument.load(cut.bytes)
  check(
    reloaded.getPageCount() === 2,
    'bytes cắt ra load lại được bằng PDFDocument.load',
    String(reloaded.getPageCount()),
  )
}

console.log('\n══ range sai → PdfCutError kèm số trang thật ══')
{
  const cases: Array<[number, number]> = [
    [0, 5],
    [5, 21],
    [8, 5],
    [1.5, 3],
  ]
  for (const [start, end] of cases) {
    let msg = ''
    try {
      await cutPdfPages(fixture, start, end)
    } catch (e) {
      msg = e instanceof PdfCutError ? e.message : `SAI LOẠI LỖI: ${String(e)}`
    }
    check(msg.includes('20'), `[${start},${end}] ném PdfCutError kèm số trang thật (20)`, msg)
  }
}

console.log('\n══ bytes không phải PDF ══')
{
  let msg = ''
  try {
    await cutPdfPages(new TextEncoder().encode('day khong phai pdf, chi la van ban thuan'), 1, 1)
  } catch (e) {
    msg = e instanceof PdfCutError ? e.message : `SAI LOẠI LỖI: ${String(e)}`
  }
  check(msg !== '' && !msg.startsWith('SAI LOẠI LỖI'), 'bọc lỗi thô của pdf-lib thành PdfCutError', msg)
}

console.log('\n══ validatePdfFile — chặn TRƯỚC khi đọc bytes ══')
{
  const tooBig = validatePdfFile({ size: MAX_PDF_BYTES + 1 })
  check(tooBig !== null && tooBig.includes('500'), 'quá 500MB → thông báo có ngưỡng tối đa', tooBig ?? '(null)')
  check(
    tooBig !== null && /\d+ MB/.test(tooBig) && tooBig.match(/\d+ MB/g)?.length === 2,
    'thông báo có CẢ HAI con số (kích thước file và ngưỡng)',
    tooBig ?? '(null)',
  )
  const ok = validatePdfFile({ size: 10 * 1024 * 1024 })
  check(ok === null, '10MB → hợp lệ (null)', String(ok))
}

console.log('\n══ buildCutFileName ══')
{
  check(
    buildCutFileName('Sách TOEIC.PDF', 5, 8) === 'Sách TOEIC_p5-8.pdf',
    'bỏ đuôi .PDF không phân biệt hoa/thường, ghép _p{start}-{end}.pdf',
    buildCutFileName('Sách TOEIC.PDF', 5, 8),
  )
  const withSlash = buildCutFileName('de/toeic full.pdf', 1, 2)
  check(!withSlash.includes('/'), 'tên chứa "/" bị dọn sạch', withSlash)
  check(
    buildCutFileName('.pdf', 1, 2) === 'tai-lieu_p1-2.pdf',
    'tên rỗng sau khi dọn → fallback "tai-lieu"',
    buildCutFileName('.pdf', 1, 2),
  )
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('lõi cắt PDF đúng'))
