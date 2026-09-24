/**
 * Phân trang bằng SỐ TRANG + ‹ › — presentational thuần, KHÔNG import `features/*`
 * (phase 02, Architecture) để bên GV (phase 05) dùng lại được mà không kéo theo bất
 * kỳ luồng luyện tập nào.
 *
 * Chỉ hiện nút số trang lân cận trang hiện tại + đầu/cuối (kiểu "1 … 4 5 6 … 20") để
 * không tràn ngang khi `totalPages` lớn. `totalPages <= 1` → không render gì (không
 * có gì để phân trang).
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Số nút số trang lân cận trang hiện tại, MỖI BÊN (không tính đầu/cuối/dấu …). */
const SIBLING_COUNT = 1

type Props = {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

/** Trả danh sách token để render — số trang thật hoặc `'ellipsis'`. */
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
