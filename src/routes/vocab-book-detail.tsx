import { useCallback, useState } from 'react'
import { FolderPlus, Loader2 } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { NumericPagination } from '@/components/numeric-pagination'
import { Button } from '@/components/ui/button'
import { bookFilterParams, isFiltered, readBookFilter, withFilter } from '@/features/vocab-books/book-filter-params'
import { BookFiltersBar } from '@/features/vocab-books/components/book-filters-bar'
import { BookProgress } from '@/features/vocab-books/components/book-progress'
import { BookWordList } from '@/features/vocab-books/components/book-word-list'
import { useBookWords } from '@/features/vocab-books/use-book-words'
import { useVocabBooks } from '@/features/vocab-books/use-vocab-books'
import { vocabBookFile } from '@/features/vocab-books/vocab-books-api'
import type { BookFilter } from '@/features/vocab-books/vocab-books-types'
import { VocabDeckPickerDialog } from '@/features/vocab/components/vocab-deck-picker-dialog'
import { rangeLabel } from '@/features/vocab/vocab-format'
import { useVocabLayout } from '@/features/vocab/vocab-layout-context'

function BookDetail({ bookId }: { bookId: string }) {
  const [params, setParams] = useSearchParams()
  const filter = readBookFilter(params)
  const { data, loading, error, bookGone, reload } = useBookWords(bookId, params.toString())
  const books = useVocabBooks()
  const { decks, reloadDecks, reloadStats } = useVocabLayout()
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [picking, setPicking] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  useBreadcrumbLabel(data?.bookName ?? null)

  const changeFilter = useCallback(
    (patch: Partial<BookFilter>) =>
      setParams((prev) => bookFilterParams({ ...readBookFilter(prev), ...patch }), {
        // Typing must not stack one history entry per keystroke; switching filters may.
        replace: 'q' in patch,
      }),
    [setParams],
  )

  if (bookGone) {
    return (
      <div className="border-border text-muted-foreground space-y-2 rounded-xl border border-dashed p-8 text-center text-sm">
        <p>{error ?? 'Sổ này không còn nữa.'}</p>
        <Link to="/vocab/books" className="text-primary font-medium underline-offset-4 hover:underline">
          Xem các sổ khác
        </Link>
      </div>
    )
  }

  const book = books.state.status === 'ready' ? (books.state.books.find((b) => b.id === bookId) ?? null) : null
  const finished = book !== null && book.wordCount > 0 && book.learnedCount >= book.wordCount
  const words = data?.words ?? []
  // Only words on the current page count: a selection never reaches out of sight.
  const selected = new Set(words.filter((w) => picked.has(w.id)).map((w) => w.id))
  const allSelected = words.length > 0 && selected.size === words.length
  const deckNameOf = (id: string) =>
    decks.status === 'ready' ? (decks.summary.decks.find((d) => d.id === id)?.name ?? null) : null
  const toggle = (id: string) => {
    setNotice(null)
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    setPicked(next)
  }

  return (
    <div className="space-y-4">
      <div className="border-border bg-card space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5">
        <h2 className="text-xl font-bold break-words">{data?.bookName ?? book?.name ?? '…'}</h2>
        {book && <BookProgress learned={book.learnedCount} total={book.wordCount} />}
        {books.state.status === 'error' && (
          <p role="alert" className="text-muted-foreground text-sm">
            Không tải được tiến độ.{' '}
            <button type="button" onClick={books.reload} className="text-primary font-medium underline-offset-4 hover:underline">
              Thử lại
            </button>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {finished ? (
            <Button type="button" disabled>
              Đã học hết sổ
            </Button>
          ) : (
            <Button asChild>
              <Link to={withFilter(`/vocab/books/${bookId}/learn`, filter)}>
                {isFiltered(filter) ? 'Học từ mới theo bộ lọc' : 'Học từ mới'}
              </Link>
            </Button>
          )}
          {book !== null && book.dueCount > 0 && (
            <Button asChild variant="outline">
              <Link to={`/vocab/review?book=${bookId}`}>Ôn {book.dueCount} từ đến hạn</Link>
            </Button>
          )}
        </div>
      </div>

      {data && <BookFiltersBar filter={filter} facets={data.facets} onChange={changeFilter} />}
      {error !== null && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="bg-destructive/10 text-destructive min-w-0 flex-1 rounded-lg p-3 text-sm">
            {error}
          </p>
          <Button type="button" variant="outline" onClick={reload}>
            Thử lại
          </Button>
        </div>
      )}
      <p role="status" className="text-sm empty:hidden">
        {notice}
      </p>

      {data === null && loading && (
        <div className="flex justify-center p-10">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}
      {data !== null && words.length === 0 && (
        <div className="border-border text-muted-foreground space-y-2 rounded-xl border border-dashed p-8 text-center text-sm">
          <p>{isFiltered(filter) ? 'Không có từ nào khớp bộ lọc.' : 'Sổ này chưa có từ nào.'}</p>
          {isFiltered(filter) && (
            <Button type="button" variant="outline" size="sm" onClick={() => setParams({})}>
              Bỏ lọc
            </Button>
          )}
        </div>
      )}
      {data !== null && words.length > 0 && (
        <div
          aria-busy={loading}
          className={`border-border bg-card rounded-2xl border shadow-sm transition-opacity ${loading ? 'opacity-60' : ''}`}
        >
          <div className="border-border bg-card sticky top-0 z-10 flex min-h-14 flex-wrap items-center gap-2 rounded-t-2xl border-b px-3 py-2 sm:px-4">
            <label className="flex cursor-pointer items-center gap-2 px-2 text-sm font-medium pointer-coarse:min-h-11">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => setPicked(allSelected ? new Set() : new Set(words.map((w) => w.id)))}
                className="accent-primary size-4"
              />
              {selected.size > 0 ? `Đã chọn ${selected.size} từ` : 'Chọn cả trang'}
            </label>
            {selected.size > 0 && (
              <div className="ml-auto flex gap-2">
                <Button type="button" size="sm" onClick={() => setPicking(true)}>
                  <FolderPlus />
                  Thêm vào bộ
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
                  Bỏ chọn
                </Button>
              </div>
            )}
          </div>
          <BookWordList words={words} selected={selected} deckNameOf={deckNameOf} onToggle={toggle} />
          <div className="border-border flex flex-col items-center justify-between gap-3 border-t p-3 sm:flex-row sm:px-4">
            <p className="text-muted-foreground text-sm">{rangeLabel(data.page, data.pageSize, data.total)}</p>
            <NumericPagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={(p) => {
                const next = bookFilterParams(filter)
                if (p > 1) next.set('page', String(p))
                setParams(next, { replace: true })
              }}
            />
          </div>
        </div>
      )}

      <VocabDeckPickerDialog
        open={picking}
        title={`Thêm ${selected.size} từ vào bộ`}
        initialDeckId={null}
        confirmLabel="Thêm"
        onClose={() => setPicking(false)}
        onPick={async (deckId) => {
          const { filed, deckName } = await vocabBookFile([...selected], deckId)
          setNotice(`Đã thêm ${filed} từ vào bộ “${deckName}”.`)
          setPicked(new Set())
          reload()
          reloadDecks()
          reloadStats()
        }}
      />
    </div>
  )
}

export function VocabBookDetailPage() {
  const { bookId = '' } = useParams()
  return <BookDetail key={bookId} bookId={bookId} />
}
