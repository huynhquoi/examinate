import { BookOpen } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { VocabBook } from '../vocab-books-types'

const n = (value: number) => value.toLocaleString('vi-VN')

function BookLink({ book, className }: { book: VocabBook; className?: string }) {
  return (
    <Link
      to={`/vocab/books/${book.id}`}
      className={cn(
        'hover:bg-accent focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 rounded-xl px-3 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2',
        className,
      )}
    >
      <BookOpen className="text-primary size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">{book.name}</span>
          {book.dueCount > 0 && (
            <span className="bg-primary-soft text-primary-soft-foreground shrink-0 rounded-full px-2 text-xs leading-5 font-bold tabular-nums">
              {n(book.dueCount)} đến hạn
            </span>
          )}
        </span>
        <span className="text-muted-foreground block text-xs tabular-nums">
          Đã học {n(book.learnedCount)}/{n(book.wordCount)}
        </span>
      </span>
    </Link>
  )
}

export function BookShortcutRows({ books }: { books: VocabBook[] }) {
  return (
    <ul aria-label="Sổ có sẵn" className="space-y-1">
      {books.map((b) => (
        <li key={b.id}>
          <BookLink book={b} />
        </li>
      ))}
    </ul>
  )
}

// Below lg the deck panel is hidden: one swipeable row keeps the word list near the top.
export function BookShortcutStrip({ books }: { books: VocabBook[] }) {
  if (books.length === 0) return null
  return (
    <section aria-label="Sổ có sẵn" className="space-y-2 lg:hidden">
      <h2 className="text-base font-bold">Sổ có sẵn</h2>
      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        {books.map((b) => (
          <li key={b.id} className="w-60 max-w-[80%] shrink-0">
            <BookLink book={b} className="border-border bg-card border shadow-sm" />
          </li>
        ))}
      </ul>
    </section>
  )
}
