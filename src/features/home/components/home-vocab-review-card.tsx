import { BookMarked } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function HomeVocabReviewCard({ due, className }: { due: number; className?: string }) {
  return (
    <div
      className={cn(
        'border-border bg-card flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] p-4',
        className,
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
        <BookMarked className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{due > 0 ? `Ôn hôm nay: ${due} thẻ` : 'Không có thẻ đến hạn'}</p>
        <p className="text-muted-foreground text-sm">Sổ từ vựng · tất cả bộ từ</p>
      </div>
      {due > 0 ? (
        <Button asChild>
          <Link to="/vocab/review">Ôn ngay</Link>
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link to="/vocab">Mở sổ từ</Link>
        </Button>
      )}
    </div>
  )
}
