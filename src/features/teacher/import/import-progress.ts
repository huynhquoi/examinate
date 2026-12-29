import type { ImportReadResult, ValidationIssue } from './import-types'

export const IMPORT_STEPS = ['File Excel', 'Media', 'Kiểm tra', 'Xác nhận'] as const

// Only "file not found" belongs to the media step; other errors naming a missing file must stay visible.
export function excelIssues(read: ImportReadResult): ValidationIssue[] {
  return read.issues.filter((issue) => !read.missingMedia.some((file) => issue.message.includes(`"${file}" không tồn tại`)))
}

// Index of the furthest step the current data allows.
export function furthestStep(read: ImportReadResult | null, title: string): number {
  if (read === null || title.trim() === '' || excelIssues(read).length > 0) return 0
  if (read.missingMedia.length > 0) return 1
  return read.ok ? 3 : 2
}
