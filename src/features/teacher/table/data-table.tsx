import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { ErrorNote } from '../components/error-note'
import { nextSort } from './table-params'
import { CLEAR_OF_BULK_BAR } from './bulk-bar-clearance'
import type { RowSelection } from './use-row-selection'

export type DataColumn<T> = {
  key: string
  header: string
  sortKey?: string
  className?: string
  render: (row: T) => ReactNode
}

type Props<T> = {
  caption: string
  columns: readonly DataColumn<T>[]
  rows: readonly T[] | undefined
  rowKey: (row: T) => string
  loading: boolean
  // True while the rows of the previous list stay up for the next one.
  stale?: boolean
  error: unknown
  emptyText: string
  // From `md` up the table scrolls in its own frame under a fixed header, back to the top when `listKey` changes.
  stickyHeader?: { listKey: string }
  // Needed only when a column has a `sortKey`.
  sort?: { value: string; onChange: (sort: string) => void }
  selection?: RowSelection & {
    idOf: (row: T) => string | null
    labelOf: (row: T) => string
  }
}

const CHECKBOX_CLASS = 'block size-4 accent-primary pointer-coarse:size-5'

// On the inner container: it is the one that scrolls, so it is the one the header can stick to.
const STICKY_HEADER_CLASS =
  'md:[&_[data-slot=table-container]]:max-h-[70dvh] md:[&_[data-slot=table-container]]:scroll-pt-14 md:[&_[data-slot=table-container]]:overflow-y-auto md:[&_th]:bg-card md:[&_th]:sticky md:[&_th]:top-0 md:[&_th]:z-10 md:[&_th]:shadow-[inset_0_-1px_0_var(--border)]'

export function DataTable<T>(props: Props<T>) {
  const { caption, columns, rows, rowKey, loading, stale = false, error, emptyText, stickyHeader, sort, selection } = props
  const frame = useRef<HTMLDivElement>(null)
  const listKey = stickyHeader?.listKey
  useLayoutEffect(() => {
    frame.current?.querySelector('[data-slot=table-container]')?.scrollTo({ top: 0 })
  }, [listKey])

  const errorNote = <ErrorNote error={error} fallback="Không tải được danh sách." />
  if (error && rows === undefined) return errorNote
  if (loading || rows === undefined) return <p className="text-muted-foreground text-sm">Đang tải…</p>
  if (rows.length === 0) {
    return error ? errorNote : <p className="text-muted-foreground py-6 text-center text-sm">{emptyText}</p>
  }

  // A failed refetch keeps the rows already loaded, under the error.
  return (
    <>
      {error ? errorNote : null}
      <div
        ref={frame}
        aria-busy={stale}
        className={cn(
          'border-border overflow-x-auto rounded-xl border-[1.5px] transition-opacity',
          stickyHeader && STICKY_HEADER_CLASS,
          selection && CLEAR_OF_BULK_BAR,
          stale && 'opacity-60',
        )}
      >
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow>
              {selection && (
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    className={CHECKBOX_CLASS}
                    aria-label="Chọn tất cả trong trang"
                    checked={selection.allSelected}
                    disabled={stale || rows.every((row) => selection.idOf(row) === null)}
                    ref={(el) => {
                      if (el) el.indeterminate = selection.selected.size > 0 && !selection.allSelected
                    }}
                    onChange={selection.toggleAll}
                  />
                </TableHead>
              )}
              {columns.map((column) => (
                <HeaderCell key={column.key} column={column} sort={sort} />
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const id = selection?.idOf(row) ?? null
              const checked = id !== null && selection !== undefined && selection.selected.has(id)
              return (
                <TableRow key={rowKey(row)} data-state={checked ? 'selected' : undefined}>
                  {selection && (
                    <TableCell>
                      {id !== null && (
                        <input
                          type="checkbox"
                          className={CHECKBOX_CLASS}
                          aria-label={`Chọn ${selection.labelOf(row)}`}
                          checked={checked}
                          disabled={stale}
                          onChange={() => selection.toggle(id)}
                        />
                      )}
                    </TableCell>
                  )}
                  {columns.map((column) => (
                    <TableCell key={column.key} className={column.className}>
                      {column.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </>
  )
}

function HeaderCell<T>({ column, sort }: { column: DataColumn<T>; sort: Props<T>['sort'] }) {
  const { sortKey } = column
  if (sortKey === undefined || sort === undefined) return <TableHead className={column.className}>{column.header}</TableHead>

  const direction = sort.value === sortKey ? 'ascending' : sort.value === `-${sortKey}` ? 'descending' : 'none'
  const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown
  return (
    <TableHead aria-sort={direction} className={column.className}>
      <button
        type="button"
        onClick={() => sort.onChange(nextSort(sort.value, sortKey))}
        className="hover:text-primary focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded-sm outline-none focus-visible:ring-2 pointer-coarse:min-h-11"
      >
        {column.header}
        <Icon aria-hidden className={cn('size-3.5', direction === 'none' && 'opacity-40')} />
      </button>
    </TableHead>
  )
}
