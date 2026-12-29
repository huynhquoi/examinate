import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { callVocab } from '@/features/vocab/vocab-api'
import type { ReviewRating } from '@/features/vocab/vocab-types'
import type { BookFilter, BookWordPage, NewWordBatch, VocabBook } from './vocab-books-types'

const filterBody = (f: BookFilter): Record<string, unknown> => ({
  ...(f.levels.length > 0 ? { levels: f.levels } : {}),
  ...(f.part !== null ? { part: f.part } : {}),
  ...(f.minTests !== null ? { minTests: f.minTests } : {}),
  ...(f.q !== '' ? { q: f.q } : {}),
})

export async function vocabBookList(): Promise<VocabBook[]> {
  const body = await callVocab('book-list', {})
  if (!Array.isArray(body.books)) throw new MalformedPayloadError('Máy chủ không trả đúng danh sách sổ.')
  return body.books as VocabBook[]
}

export async function vocabBookWords(bookId: string, filter: BookFilter, page: number): Promise<BookWordPage> {
  const body = await callVocab('book-words', { bookId, page, ...filterBody(filter) })
  if (!Array.isArray(body.words)) throw new MalformedPayloadError('Máy chủ không trả đúng danh sách từ.')
  return body as unknown as BookWordPage
}

export async function vocabBookNew(bookId: string, filter: BookFilter): Promise<NewWordBatch> {
  const body = await callVocab('book-new', { bookId, ...filterBody(filter) })
  if (!Array.isArray(body.words)) throw new MalformedPayloadError('Máy chủ không trả đúng danh sách từ mới.')
  return body as unknown as NewWordBatch
}

export async function vocabBookLearn(wordId: string, rating: ReviewRating): Promise<void> {
  await callVocab('book-learn', { wordId, rating })
}

export async function vocabBookFile(wordIds: string[], deckId: string): Promise<{ filed: number; deckName: string }> {
  const body = await callVocab('book-file', { wordIds, deckId })
  return { filed: Number(body.filed) || 0, deckName: String(body.deckName ?? '') }
}
