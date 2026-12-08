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

export async function readPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await loadSourcePdf(bytes)
  return doc.getPageCount()
}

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

// eslint-disable-next-line no-control-regex
const UNSAFE_FILENAME_CHARS = /[/\\:*?"<>|\x00-\x1f]/g

export function buildCutFileName(originalName: string, start: number, end: number): string {
  const withoutExtension = originalName.replace(/\.pdf$/i, '')
  const cleaned = withoutExtension.replace(UNSAFE_FILENAME_CHARS, '-').trim()
  const base = cleaned.length > 0 ? cleaned : 'tai-lieu'
  return `${base}_p${start}-${end}.pdf`
}
