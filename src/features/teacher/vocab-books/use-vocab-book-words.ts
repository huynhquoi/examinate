import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TableState } from '../table/table-params'
import { EdgeFunctionError } from '../unwrap-function-response'
import { VOCAB_BOOKS_KEY } from './use-vocab-books'
import type { BookWordsFilter } from './vocab-book-words-schema'
import { listBookWords, type BookWordsQuery } from './vocab-books-api'

// Same caps as the server, which answers 400 above them.
const MAX_QUERY_CHARS = 100
const MAX_PAGE = 1000

const isNotFound = (error: unknown) => error instanceof EdgeFunctionError && error.code === 'not_found'

export function useVocabBookWords(bookId: string, state: TableState<BookWordsFilter>, enabled: boolean) {
  const { part, level, edited } = state.filters
  const query: BookWordsQuery = {
    bookId,
    query: state.q.slice(0, MAX_QUERY_CHARS),
    part: part === null ? null : Number(part),
    level,
    edited: edited !== null,
    page: Math.min(state.page, MAX_PAGE),
  }
  const words = useQuery({
    queryKey: [...VOCAB_BOOKS_KEY, 'words', query],
    queryFn: () => listBookWords(query),
    placeholderData: keepPreviousData,
    enabled,
    retry: (count, error) => !isNotFound(error) && count < 1,
  })
  return { ...words, notFound: isNotFound(words.error) }
}
