export const MAX_PDF_BYTES = 500 * 1024 * 1024

const toMb = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(0)

export function validatePdfFile(file: { size: number }): string | null {
  if (file.size > MAX_PDF_BYTES) {
    return `File nặng ${toMb(file.size)} MB, tối đa ${toMb(MAX_PDF_BYTES)} MB.`
  }
  return null
}
