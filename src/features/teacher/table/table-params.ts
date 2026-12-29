export const SEARCH_MAX_LENGTH = 100
const PAGE_PATTERN = /^[1-9]\d{0,5}$/

export type TableSchema<F extends string> = {
  // One entry per filter: does this raw URL value make sense for it?
  filters: Record<F, (value: string) => boolean>
  sorts: readonly string[]
  defaultSort: string
}

export type TableState<F extends string> = {
  q: string
  page: number
  sort: string
  filters: Record<F, string | null>
}

export type TablePatch<F extends string> = {
  q?: string
  page?: number
  sort?: string
  filters?: Partial<Record<F, string | null>>
}

// By code point: cutting an emoji in half gives text the database refuses.
const clipQuery = (q: string) => Array.from(q.trim()).slice(0, SEARCH_MAX_LENGTH).join('')

export function readTableParams<F extends string>(params: URLSearchParams, schema: TableSchema<F>): TableState<F> {
  const page = params.get('page') ?? ''
  const sort = params.get('sort') ?? ''
  const filters = {} as Record<F, string | null>
  for (const name of Object.keys(schema.filters) as F[]) {
    const value = params.get(name)
    filters[name] = value !== null && schema.filters[name](value) ? value : null
  }
  return {
    q: clipQuery(params.get('q') ?? ''),
    page: PAGE_PATTERN.test(page) ? Number(page) : 1,
    sort: schema.sorts.includes(sort) ? sort : schema.defaultSort,
    filters,
  }
}

function put(params: URLSearchParams, name: string, value: string | null) {
  if (value === null || value === '') params.delete(name)
  else params.set(name, value)
}

export function patchTableParams<F extends string>(
  current: URLSearchParams,
  patch: TablePatch<F>,
  schema: TableSchema<F>,
): URLSearchParams {
  const next = new URLSearchParams(current)
  // Any other list than the current one starts at its first page.
  next.delete('page')
  if (patch.page !== undefined && patch.page > 1) next.set('page', String(patch.page))
  if (patch.q !== undefined) put(next, 'q', clipQuery(patch.q))
  if (patch.sort !== undefined) put(next, 'sort', patch.sort === schema.defaultSort ? null : patch.sort)
  for (const [name, value] of Object.entries(patch.filters ?? {})) put(next, name, value as string | null)
  return next
}

// Header click: ascending first, then the reverse.
export const nextSort = (current: string, key: string) => (current === key ? `-${key}` : key)
