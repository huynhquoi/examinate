import { VOCAB_LIMITS } from '@/lib/vocab/vocab-text'
import type { BookFilter } from './vocab-books-types'

export const BOOK_LEVELS: readonly string[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
export const MIN_TESTS_CHOICES: readonly number[] = [2, 5]
// Longer queries are refused by the server.
export const QUERY_MAX = VOCAB_LIMITS.wordMax

export function readBookFilter(params: URLSearchParams): BookFilter {
  const wanted = (params.get('level') ?? '').split(',')
  const part = Number(params.get('part'))
  const tests = Number(params.get('tests'))
  return {
    levels: BOOK_LEVELS.filter((l) => wanted.includes(l)),
    part: Number.isInteger(part) && part >= 1 && part <= 7 ? part : null,
    minTests: MIN_TESTS_CHOICES.includes(tests) ? tests : null,
    q: (params.get('q') ?? '').trim().slice(0, QUERY_MAX),
  }
}

export const readPage = (params: URLSearchParams): number =>
  Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

export const isFiltered = (f: BookFilter): boolean =>
  f.levels.length > 0 || f.part !== null || f.minTests !== null || f.q !== ''

// Page is left out on purpose: any filter change restarts from page 1.
export function bookFilterParams(f: BookFilter): URLSearchParams {
  const params = new URLSearchParams()
  if (f.levels.length > 0) params.set('level', f.levels.join(','))
  if (f.part !== null) params.set('part', String(f.part))
  if (f.minTests !== null) params.set('tests', String(f.minTests))
  if (f.q !== '') params.set('q', f.q)
  return params
}

export function withFilter(path: string, f: BookFilter): string {
  const query = bookFilterParams(f).toString()
  return query === '' ? path : `${path}?${query}`
}
