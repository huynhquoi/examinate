import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable, type DataColumn } from '../../table/data-table'
import type { BookWord } from '../vocab-books-api'

type Props = {
  words: BookWord[] | undefined
  loading: boolean
  stale: boolean
  error: unknown
  emptyText: string
  sort: { value: string; onChange: (sort: string) => void }
  onEdit: (word: BookWord) => void
}

const day = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' })

export function BookWordsTable({ onEdit, words, ...table }: Props) {
  const columns: DataColumn<BookWord>[] = [
    {
      key: 'word',
      header: 'Từ',
      className: 'min-w-32 [td&]:align-top whitespace-normal',
      render: (w) => (
        <>
          <span className="font-medium">{w.word}</span>
          {w.pos !== null && <span className="text-muted-foreground block text-xs">{w.pos}</span>}
        </>
      ),
    },
    {
      key: 'meaning',
      header: 'Nghĩa',
      className: 'min-w-56 [td&]:align-top whitespace-pre-line',
      render: (w) => w.meaning,
    },
    { key: 'level', header: 'Cấp độ', className: '[td&]:align-top', render: (w) => w.level ?? '–' },
    { key: 'part', header: 'Part', className: '[td&]:align-top tabular-nums', render: (w) => w.part ?? '–' },
    {
      key: 'edited',
      header: 'Sửa tay',
      className: 'text-muted-foreground [td&]:align-top',
      render: (w) => (w.edited_at === null ? '–' : day.format(new Date(w.edited_at))),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right [td&]:align-top',
      render: (w) => (
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Sửa từ ${w.word}`} onClick={() => onEdit(w)}>
          <Pencil />
        </Button>
      ),
    },
  ]
  return <DataTable {...table} caption="Từ trong sổ" columns={columns} rows={words} rowKey={(w) => w.id} />
}
