import { Pencil, Play, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ModeTab } from './exam-mode-dialog'

type Props = {
  examId: string
  resumeParts: number[] | null
  onOpenMode: (tab: ModeTab) => void
}

export function ExamModeButtons({ examId, resumeParts, onOpenMode }: Props) {
  return (
    <div className="mt-auto flex flex-wrap gap-2">
      {resumeParts !== null && (
        <Link
          to={`/practice/${examId}/study?parts=${resumeParts.join(',')}`}
          className={cn(
            buttonVariants({ size: 'sm' }),
            'bg-success-soft-foreground text-background w-full hover:opacity-90 sm:w-auto',
          )}
        >
          <Play aria-hidden />
          Tiếp tục
        </Link>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="border-success-soft-foreground text-success-soft-foreground flex-1"
        onClick={() => onOpenMode('test')}
      >
        <Trophy aria-hidden />
        Thi thử
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="border-primary text-primary flex-1"
        onClick={() => onOpenMode('study')}
      >
        <Pencil aria-hidden />
        Luyện tập
      </Button>
    </div>
  )
}
