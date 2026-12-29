import { Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { BookProgress } from '@/features/vocab-books/components/book-progress'
import { useVocabBooks } from '@/features/vocab-books/use-vocab-books'

export function VocabBooksPage() {
  const { state, reload } = useVocabBooks()

  if (state.status === 'loading') {
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="space-y-3">
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {state.message}
        </p>
        <Button type="button" variant="outline" onClick={reload}>
          Thử lại
        </Button>
      </div>
    )
  }
  if (state.books.length === 0) {
    return (
      <p className="border-border text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
        Chưa có sổ từ nào.
      </p>
    )
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {state.books.map((b) => (
        <li key={b.id}>
          <Link
            to={`/vocab/books/${b.id}`}
            className="border-border bg-card hover:border-primary focus-visible:ring-ring/50 block h-full space-y-3 rounded-2xl border p-4 shadow-sm transition-colors outline-none focus-visible:ring-2 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="min-w-0 text-lg font-bold break-words">{b.name}</h2>
              {b.dueCount > 0 && <Badge className="shrink-0">{b.dueCount} đến hạn</Badge>}
            </div>
            <BookProgress learned={b.learnedCount} total={b.wordCount} />
          </Link>
        </li>
      ))}
    </ul>
  )
}
