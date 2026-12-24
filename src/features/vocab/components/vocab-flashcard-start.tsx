import { Play, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabDeckSummary } from '../vocab-types'
import { VocabFilterSelect } from './vocab-filter-select'

type Props = { summary: VocabDeckSummary | null; deck: string; onDeckChange: (deck: string) => void }

export function VocabFlashcardStart({ summary, deck, onDeckChange }: Props) {
  const counts =
    summary === null
      ? null
      : deck === DECK_ALL
        ? summary.total
        : deck === DECK_UNCATEGORIZED
          ? summary.uncategorized
          : (summary.decks.find((d) => d.id === deck) ?? null)
  const to = deck === DECK_ALL ? '/vocab/review' : `/vocab/review?deck=${encodeURIComponent(deck)}`
  const options = [
    { value: DECK_ALL, label: 'Tất cả bộ' },
    { value: DECK_UNCATEGORIZED, label: 'Chưa phân loại' },
    ...(summary?.decks ?? []).map((d) => ({ value: d.id, label: d.name })),
  ]

  return (
    <section className="border-border bg-card mx-auto w-full max-w-xl space-y-4 rounded-2xl border p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-bold">Ôn tập Flashcard</h2>
        <p className="text-muted-foreground text-sm">Chọn bộ từ rồi bắt đầu ôn các thẻ đã đến hạn.</p>
      </div>
      <VocabFilterSelect icon={Tag} label="Chọn bộ từ để ôn" value={deck} onChange={onDeckChange} options={options} />
      <p className="text-sm">
        {counts === null ? 'Đang tải…' : <><strong className="text-primary-soft-foreground text-lg">{counts.dueCount}</strong> thẻ đến hạn ôn</>}
      </p>
      {counts !== null && counts.dueCount > 0 ? (
        <Button asChild size="lg" className="w-full">
          <Link to={to}>
            <Play aria-hidden />
            Bắt đầu ôn tập ({counts.dueCount})
          </Link>
        </Button>
      ) : (
        <Button type="button" size="lg" className="w-full" disabled>
          <Play aria-hidden />
          {counts === null ? 'Bắt đầu ôn tập' : 'Hôm nay đã ôn xong'}
        </Button>
      )}
    </section>
  )
}
