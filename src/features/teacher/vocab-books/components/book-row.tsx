import { useState } from 'react'
import { Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { TableCell, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useSetBookHidden } from '../use-vocab-books'
import type { VocabBook } from '../vocab-books-api'
import { BookDeleteDialog } from './book-delete-dialog'
import { BookRenameDialog } from './book-rename-dialog'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export function BookRow({ book }: { book: VocabBook }) {
  const setHidden = useSetBookHidden()
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const visible = !(setHidden.isPending ? setHidden.variables.isHidden : book.isHidden)
  const close = () => setDialog(null)

  return (
    <TableRow>
      <TableCell className="min-w-40 font-medium whitespace-normal">
        <Link
          to={`/admin/vocab-books/${book.id}`}
          className="hover:text-primary underline-offset-4 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
        >
          {book.name}
        </Link>
      </TableCell>
      <TableCell className="tabular-nums">{book.wordCount.toLocaleString('vi-VN')}</TableCell>
      <TableCell className="text-muted-foreground">{dateTime.format(new Date(book.updatedAt))}</TableCell>
      <TableCell>
        <button
          type="button"
          role="switch"
          aria-checked={visible}
          aria-label={`Hiện sổ ${book.name} cho học viên`}
          disabled={setHidden.isPending}
          onClick={() => setHidden.mutate({ bookId: book.id, isHidden: visible })}
          className="inline-flex items-center gap-2 text-sm disabled:opacity-60 pointer-coarse:min-h-11"
        >
          <span className={cn('flex h-5 w-9 items-center rounded-full p-0.5', visible ? 'bg-primary' : 'bg-muted-foreground/40')}>
            <span className={cn('size-4 rounded-full bg-white transition-transform', visible && 'translate-x-4')} />
          </span>
          {visible ? 'Hiện' : 'Ẩn'}
        </button>
        {setHidden.error && (
          <p role="alert" className="text-destructive text-xs whitespace-normal">
            {setHidden.error.message}
          </p>
        )}
      </TableCell>
      <TableCell className="text-right">
        <DropdownMenu>
          <DropdownMenuTrigger
            className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
            aria-label={`Thao tác với sổ ${book.name}`}
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog('rename')}>
              <Pencil />
              Đổi tên
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog('delete')}>
              <Trash2 />
              Xoá sổ
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {dialog === 'rename' && <BookRenameDialog book={book} onClose={close} />}
        {dialog === 'delete' && <BookDeleteDialog book={book} onClose={close} />}
      </TableCell>
    </TableRow>
  )
}
