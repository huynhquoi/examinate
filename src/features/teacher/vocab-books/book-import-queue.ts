import { collapseSpaces } from '@/lib/vocab/vocab-text'
import type { BookApplyResult, BookIssues, BookPreview } from './vocab-books-api'

const BIG_REMOVAL_RATIO = 0.1

export type ImportState =
  | { status: 'checking' }
  | { status: 'invalid'; issues: BookIssues }
  | { status: 'failed'; message: string }
  | { status: 'ready'; preview: BookPreview }
  | { status: 'importing'; preview: BookPreview }
  | { status: 'done'; result: BookApplyResult }

export type ImportItem = {
  key: number
  file: File
  name: string
  removalConfirmed: boolean
  state: ImportState
}

export type ReadyItem = ImportItem & { state: Extract<ImportState, { status: 'ready' }> }

export const defaultBookName = (fileName: string): string => collapseSpaces(fileName.replace(/\.xlsx$/i, ''))

// Same comparison as the DB unique index: lower(btrim(name)).
const nameKey = (name: string) => collapseSpaces(name).toLowerCase()

export function duplicateNameKeys(items: ImportItem[]): Set<number> {
  const open = items.filter((i) => i.state.status !== 'done')
  return new Set(open.filter((i) => open.some((o) => o.key !== i.key && nameKey(o.name) === nameKey(i.name))).map((i) => i.key))
}

export const removesTooMany = (p: BookPreview): boolean => p.removed > p.currentCount * BIG_REMOVAL_RATIO

export function importableItems(items: ImportItem[]): ReadyItem[] {
  const duplicates = duplicateNameKeys(items)
  return items.filter(
    (i): i is ReadyItem =>
      i.state.status === 'ready' && !duplicates.has(i.key) && (i.removalConfirmed || !removesTooMany(i.state.preview)),
  )
}
