import type { TableSchema } from '../table/table-params'

export type BookWordsFilter = 'part' | 'level' | 'edited'

export const WORD_PARTS = ['1', '2', '3', '4', '5', '6', '7'] as const
export const WORD_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

export const BOOK_WORDS_SCHEMA: TableSchema<BookWordsFilter> = {
  filters: {
    part: (value) => (WORD_PARTS as readonly string[]).includes(value),
    level: (value) => (WORD_LEVELS as readonly string[]).includes(value),
    edited: (value) => value === '1',
  },
  sorts: ['position'],
  defaultSort: 'position',
}
