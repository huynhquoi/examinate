import { charLength, collapseSpaces } from '../../../src/lib/vocab/vocab-text.ts'
import { json } from '../_shared/http.ts'

const BOOK_NAME_MAX = 80

export function readBookName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = collapseSpaces(raw)
  return name !== '' && charLength(name) <= BOOK_NAME_MAX ? name : null
}

export const badName = () =>
  json({ error: 'bad_name', message: `Tên sổ phải có từ 1 đến ${BOOK_NAME_MAX} ký tự.` }, 400)
