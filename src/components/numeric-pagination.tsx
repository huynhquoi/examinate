import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const SIBLING_COUNT = 1

type Props = {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

function buildPageTokens(page: number, totalPages: number): (number | 'ellipsis')[] {
  const first = 1
  const last = totalPages
  const start = Math.max(first, page - SIBLING_COUNT)
  const end = Math.min(last, page + SIBLING_COUNT)

  const tokens: (number | 'ellipsis')[] = []
  tokens.push(first)
  if (start > first + 1) tokens.push('ellipsis')
  for (let p = Math.max(start, first + 1); p <= Math.min(end, last - 1); p++) tokens.push(p)
  if (end < last - 1) tokens.push('ellipsis')
  if (last > first) tokens.push(last)
  return tokens
}

export function NumericPagination({ page, pageSize, total, onPageChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  if (totalPages <= 1) return null

  const tokens = buildPageTokens(page, totalPages)

  return (
    <nav aria-label="Phân trang" className="flex items-center justify-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Trang trước"
      >
        <ChevronLeft />
      </Button>

      {tokens.map((token, i) =>
        token === 'ellipsis' ? (
          <span key={`ellipsis-${i}`} className="text-muted-foreground px-1.5 text-sm">
            …
          </span>
        ) : (
          <button
            key={token}
            type="button"
            aria-current={token === page ? 'page' : undefined}
            onClick={() => onPageChange(token)}
            className={cn(
              'h-8 min-w-8 rounded-md px-2 text-sm font-medium tabular-nums transition-colors',
              token === page
                ? 'bg-primary text-primary-foreground'
                : 'hover:bg-accent text-foreground',
            )}
          >
            {token}
          </button>
        ),
      )}

      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        aria-label="Trang sau"
      >
        <ChevronRight />
      </Button>
    </nav>
  )
}
