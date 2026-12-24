import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { readIdentityToken } from '@/features/practice/practice-identity-store'
import { withFunctionRegion } from '@/lib/edge-function-region'
import {
  DECK_ALL,
  type DueBatch,
  type ReviewRating,
  type VocabCard,
  type VocabCardFields,
  type VocabCardPage,
  type VocabDeck,
  type VocabDeckFilter,
  type VocabDeckSummary,
  type VocabExamCount,
  type VocabListParams,
  type VocabStats,
  type VocabSource,
} from './vocab-types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

export class VocabConflictError extends Error {
  readonly code: string
  readonly cardId: string | null

  constructor(code: string, message: string, cardId: string | null) {
    super(message)
    this.name = 'VocabConflictError'
    this.code = code
    this.cardId = cardId
  }
}

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function fetchVocab(action: string, extra: Record<string, unknown>): Promise<Response> {
  const identityToken = readIdentityToken()
  if (identityToken === null) {
    throw new PracticeRejectedError('Không xác định được học sinh. Vào lại bằng tên.')
  }

  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('vocab')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, action, ...extra }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    const message = typeof body?.message === 'string' ? body.message : 'Không thực hiện được. Thử lại.'
    if (res.status === 409) {
      throw new VocabConflictError(
        typeof body?.error === 'string' ? body.error : 'conflict',
        message,
        typeof body?.cardId === 'string' ? body.cardId : null,
      )
    }
    throw new PracticeRejectedError(message)
  }
  if (!res.ok) throw new Error(`vocab lỗi ${res.status}`)
  return res
}

async function callVocab(action: string, extra: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetchVocab(action, extra)
  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

function cardOf(body: Record<string, unknown>): VocabCard {
  const card = body.card
  if (card === null || typeof card !== 'object') throw new MalformedPayloadError('Máy chủ không trả thẻ từ.')
  return card as VocabCard
}

function deckOf(body: Record<string, unknown>): Pick<VocabDeck, 'id' | 'name' | 'createdAt'> {
  const deck = body.deck
  if (deck === null || typeof deck !== 'object') throw new MalformedPayloadError('Máy chủ không trả bộ từ.')
  return deck as VocabDeck
}

function filterBody(p: Omit<VocabListParams, 'page'>): Record<string, unknown> {
  return {
    sort: p.sort,
    ...(p.examId ? { examId: p.examId } : {}),
    ...(p.deck !== DECK_ALL ? { deck: p.deck } : {}),
    ...(p.status ? { status: p.status } : {}),
    ...(p.q.trim() !== '' ? { q: p.q } : {}),
  }
}

export async function vocabList(params: VocabListParams): Promise<VocabCardPage> {
  const { page, ...filter } = params
  const body = await callVocab('list', { page, ...filterBody(filter) })
  if (!Array.isArray(body.cards)) throw new MalformedPayloadError('Máy chủ không trả đúng danh sách thẻ.')
  return body as unknown as VocabCardPage
}

export async function vocabStats(): Promise<VocabStats> {
  const body = await callVocab('stats', {})
  if (typeof body.total !== 'number' || !Array.isArray(body.reviewsPerDay)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng thống kê sổ từ.')
  }
  return body as unknown as VocabStats
}

// Exports the whole filtered list (all pages); the server builds the xlsx.
export async function vocabExport(filter: Omit<VocabListParams, 'page'>): Promise<Blob> {
  const res = await fetchVocab('export', filterBody(filter))
  return res.blob()
}

export async function vocabExamCounts(): Promise<VocabExamCount[]> {
  const body = await callVocab('exam-counts', {})
  if (!Array.isArray(body.counts)) throw new MalformedPayloadError('Máy chủ không trả đúng số ghi chú theo đề.')
  return body.counts as VocabExamCount[]
}

function sourceBody(source: VocabSource): Record<string, unknown> {
  if (source.kind === 'manual') return { sourceKind: 'manual' }
  return {
    sourceKind: source.kind,
    examId: source.examId,
    groupId: source.groupId,
    ...(source.kind === 'practice' && source.questionId !== null ? { questionId: source.questionId } : {}),
  }
}

export async function vocabCreate(fields: VocabCardFields, source: VocabSource): Promise<VocabCard> {
  return cardOf(await callVocab('create', { ...fields, ...sourceBody(source) }))
}

export async function vocabUpdate(cardId: string, fields: Partial<VocabCardFields>): Promise<VocabCard> {
  return cardOf(await callVocab('update', { cardId, ...fields }))
}

export async function vocabDelete(cardId: string): Promise<void> {
  await callVocab('delete', { cardId })
}

export async function vocabDeckList(): Promise<VocabDeckSummary> {
  const body = await callVocab('deck-list', {})
  if (!Array.isArray(body.decks)) throw new MalformedPayloadError('Máy chủ không trả đúng danh sách bộ từ.')
  return body as unknown as VocabDeckSummary
}

export async function vocabDeckCreate(name: string) {
  return deckOf(await callVocab('deck-create', { name }))
}

export async function vocabDeckRename(deckId: string, name: string) {
  return deckOf(await callVocab('deck-rename', { deckId, name }))
}

export async function vocabDeckDelete(deckId: string): Promise<{ movedCards: number }> {
  const body = await callVocab('deck-delete', { deckId })
  return { movedCards: typeof body.movedCards === 'number' ? body.movedCards : 0 }
}

export async function vocabDue(deck: VocabDeckFilter): Promise<DueBatch> {
  const body = await callVocab('due', deck !== DECK_ALL ? { deck } : {})
  if (!Array.isArray(body.cards)) throw new MalformedPayloadError('Máy chủ không trả đúng danh sách thẻ đến hạn.')
  return body as unknown as DueBatch
}

// 409 review_conflict surfaces as VocabConflictError: the card was already graded by another request.
export async function vocabReview(cardId: string, rating: ReviewRating, reps: number): Promise<void> {
  await callVocab('review', { cardId, rating, reps })
}
