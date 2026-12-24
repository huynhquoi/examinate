import { cn } from '@/lib/utils'
import { difficultyLevel } from '../vocab-format'
import type { VocabCard } from '../vocab-types'

const LABEL = { 1: 'Dễ', 2: 'Trung bình', 3: 'Khó' } as const

export function VocabDifficultyDots({ card }: { card: Pick<VocabCard, 'difficulty' | 'reps'> }) {
  const level = difficultyLevel(card)
  if (level === null) return <span className="text-muted-foreground">—</span>
  return (
    <span role="img" aria-label={`Độ khó: ${LABEL[level]}`} title={LABEL[level]} className="inline-flex gap-1">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn(
            'size-2.5 rounded-full border',
            n <= level
              ? level === 1
                ? 'border-green-500 bg-green-500'
                : 'border-orange-500 bg-orange-500'
              : 'border-muted-foreground/40',
          )}
        />
      ))}
    </span>
  )
}
