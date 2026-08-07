/**
 * Cắt một khoảng trang ra khỏi PDF bằng `pdf-lib`. HÀM THUẦN — không DOM, không
 * `File`/`Blob`, chỉ `Uint8Array` vào và `Uint8Array` ra.
 *
 * ─── VÌ SAO 1-INDEXED, QUY ĐỔI Ở ĐÚNG MỘT CHỖ ────────────────────────────────
 *
 * GV đọc số trang trên trình xem PDF của máy — luôn 1-indexed, inclusive.
 * `copyPages` của pdf-lib nhận chỉ số 0-based. Quy đổi diễn ra CHỈ TRONG
 * `cutPdfPages`, không rò ra hàm nào khác — lệch 1-indexed/0-based là loại bug
 * im lặng nếu phải nhớ quy đổi đúng ở nhiều nơi.
 *
 * ─── VÌ SAO HAI LẦN PARSE ────────────────────────────────────────────────────
 *
 * `readPdfPageCount` parse lần một để UI hiện "Tổng N trang" trước khi GV nhập
 * khoảng; `cutPdfPages` parse lần hai lúc cắt thật. Đổi lại: lib chỉ nói chuyện
 * bằng `Uint8Array`, không phải giữ instance `PDFDocument` sống giữa hai lần gọi.
 *
 * ─── VÌ SAO KHÔNG `ignoreEncryption` ─────────────────────────────────────────
 *
 * Mở khoá file người khác không phải việc của công cụ này. PDF có mật khẩu phải
 * ném lỗi rõ ràng ngay ở bước load, không được âm thầm giải mã.
 */

import { EncryptedPDFError, PDFDocument } from 'pdf-lib'

export class PdfCutError extends Error {}

async function loadSourcePdf(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes)
  } catch (error) {
    if (error instanceof EncryptedPDFError) {
      throw new PdfCutError(
        'File PDF này có mật khẩu. Công cụ không mở khoá file — hãy gỡ mật khẩu trước rồi tải lên lại.',
      )
    }
    throw new PdfCutError('File hỏng hoặc không phải file PDF hợp lệ.')
  }
}

/** Parse lần một — chỉ để UI hiện tổng số trang trước khi GV nhập khoảng. */
export async function readPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await loadSourcePdf(bytes)
  return doc.getPageCount()
}

/**
 * `start`/`end` là 1-indexed, inclusive. Mọi nhánh sai đều kèm SỐ TRANG THẬT của
 * file — "file quá lớn" hay "khoảng sai" không cho GV biết trang cuối là trang nào.
 */
function assertValidRange(start: number, end: number, pageCount: number): void {
  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    throw new PdfCutError(`Trang bắt đầu và kết thúc phải là số nguyên. File có ${pageCount} trang.`)
  }
  if (start < 1 || end > pageCount) {
    const badPage = start < 1 ? start : end
    throw new PdfCutError(`File có ${pageCount} trang, không có trang ${badPage}.`)
  }
  if (start > end) {
    throw new PdfCutError(
      `Trang bắt đầu (${start}) phải nhỏ hơn hoặc bằng trang kết thúc (${end}). File có ${pageCount} trang.`,
    )
  }
}

export async function cutPdfPages(
  bytes: Uint8Array,
  start: number,
  end: number,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const src = await loadSourcePdf(bytes)
  const pageCount = src.getPageCount()
  assertValidRange(start, end, pageCount)

  // Quy đổi 1-indexed inclusive (GV đọc) → 0-based (pdf-lib) — ĐÚNG MỘT CHỖ.
  const indices = Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i)

  try {
    const out = await PDFDocument.create()
    const copiedPages = await out.copyPages(src, indices)
    for (const page of copiedPages) out.addPage(page)
    const cutBytes = await out.save()
    return { bytes: cutBytes, pageCount }
  } catch (error) {
    if (error instanceof PdfCutError) throw error
    throw new PdfCutError(`Không cắt được trang ${start}-${end}: file PDF có thể bị hỏng.`)
  }
}

// Ký tự điều khiển (ASCII 0-31) là ký tự KHÔNG AN TOÀN trong tên file trên một số hệ điều
// hành — liệt kê có chủ ý, không phải regex viết nhầm.
// eslint-disable-next-line no-control-regex
const UNSAFE_FILENAME_CHARS = /[/\\:*?"<>|\x00-\x1f]/g

/**
 * Tên file cắt ra: bỏ đuôi `.pdf`/`.PDF`, thay ký tự không an toàn bằng `-`, ghép
 * `_p{start}-{end}.pdf`. Rỗng sau khi dọn (VD tên gốc chỉ toàn ký tự không an toàn) →
 * `tai-lieu`, để tránh tải xuống một file tên `_p5-8.pdf` khó hiểu.
 */
export function buildCutFileName(originalName: string, start: number, end: number): string {
  const withoutExtension = originalName.replace(/\.pdf$/i, '')
  const cleaned = withoutExtension.replace(UNSAFE_FILENAME_CHARS, '-').trim()
  const base = cleaned.length > 0 ? cleaned : 'tai-lieu'
  return `${base}_p${start}-${end}.pdf`
}
