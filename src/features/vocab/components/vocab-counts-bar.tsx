import { Link } from 'react-router-dom'
import { Repeat } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DECK_ALL, type VocabCounts, type VocabDeckFilter } from '../vocab-types'

type Props = { counts: VocabCounts; deck: VocabDeckFilter }

export function VocabCountsBar({ counts, deck }: Props) {
  const to = deck === DECK_ALL ? '/vocab/review' : `/vocab/review?deck=${encodeURIComponent(deck)}`
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-muted-foreground text-sm">
        {counts.cardCount} thẻ · {counts.dueCount} thẻ đến hạn ôn
      </p>
      {counts.dueCount > 0 ? (
        <Button asChild size="sm">
          <Link to={to}>
            <Repeat aria-hidden />
            Ôn tập ({counts.dueCount})
          </Link>
        </Button>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled>
          <Repeat aria-hidden />
          Ôn tập (0)
        </Button>
      )}
    </div>
  )
}
