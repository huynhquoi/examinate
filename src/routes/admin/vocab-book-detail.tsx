import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { NumericPagination } from '@/components/numeric-pagination'
import { PageHeader } from '@/components/page-header'
import { TableToolbar } from '@/features/teacher/table/table-toolbar'
import { useTableParams } from '@/features/teacher/table/use-table-params'
import { BookWordEditDialog } from '@/features/teacher/vocab-books/components/book-word-edit-dialog'
import { BookWordsFilters } from '@/features/teacher/vocab-books/components/book-words-filters'
import { BookWordsTable } from '@/features/teacher/vocab-books/components/book-words-table'
import { useVocabBookWords } from '@/features/teacher/vocab-books/use-vocab-book-words'
import { BOOK_WORDS_SCHEMA } from '@/features/teacher/vocab-books/vocab-book-words-schema'
import type { BookWord } from '@/features/teacher/vocab-books/vocab-books-api'

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const BACK = { label: 'Sổ từ vựng', to: '/admin/vocab-books' }

export function AdminVocabBookDetail() {
  const { bookId = '' } = useParams<{ bookId: string }>()
  const validId = UUID.test(bookId)
  const { state, update, search } = useTableParams(BOOK_WORDS_SCHEMA)
  const [editing, setEditing] = useState<BookWord | null>(null)
  const list = useVocabBookWords(bookId, state, validId)
  const book = list.data?.book
  useBreadcrumbLabel(book?.name)

  const pastEnd = state.page > 1 && !list.isPlaceholderData && list.data?.words.length === 0
  useEffect(() => {
    if (pastEnd) update({ page: 1 }, { replace: true })
  }, [pastEnd, update])

  if (!validId || list.notFound) {
    return (
      <div className="w-full space-y-4">
        <PageHeader title="Không thấy sổ này" back={BACK} />
        <p className="text-muted-foreground text-sm">Sổ đã bị xoá hoặc đường dẫn không đúng.</p>
      </div>
    )
  }

  const filtered = state.q !== '' || Object.values(state.filters).some((v) => v !== null)
  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={book?.name ?? 'Sổ từ'}
        meta={book && `${book.wordCount.toLocaleString('vi-VN')} từ · ${book.isHidden ? 'Đang ẩn với học viên' : 'Học viên đang thấy'}`}
        back={BACK}
      />
      <TableToolbar searchLabel="Tìm theo từ hoặc nghĩa" query={state.q} onSearch={search}>
        <BookWordsFilters filters={state.filters} onChange={update} />
      </TableToolbar>
      <BookWordsTable
        words={list.data?.words}
        loading={list.isPending}
        stale={list.isPlaceholderData}
        error={list.error}
        emptyText={filtered ? 'Không có từ nào khớp.' : 'Sổ chưa có từ nào.'}
        sort={{ value: state.sort, onChange: (sort) => update({ sort }) }}
        onEdit={setEditing}
      />
      {list.data && (
        <NumericPagination
          page={state.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          onPageChange={(page) => update({ page })}
        />
      )}
      {editing !== null && <BookWordEditDialog word={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
