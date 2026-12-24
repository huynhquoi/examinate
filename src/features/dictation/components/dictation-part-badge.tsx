import { cn } from '@/lib/utils'
import { PART_TITLE } from '../dictation-group-label'

const PART_TONE: Record<number, string> = {
  1: 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground',
  2: 'border-success-soft-border bg-success-soft text-success-soft-foreground',
  3: 'border-accent-pink-soft-border bg-accent-pink-soft text-accent-pink-soft-foreground',
  4: 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300',
}

export function DictationPartBadge({ part }: { part: number }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        PART_TONE[part] ?? 'border-border bg-card text-muted-foreground',
      )}
    >
      Part {part} · {PART_TITLE[part] ?? ''}
    </span>
  )
}
