/**
 * TabBar "Luyện nghe" / "Lịch sử" trên màn hub của `/dictation` (phase 04,
 * Architecture) — "Lịch sử" điều hướng sang route riêng `/dictation/history`.
 * Presentational thuần, tách khỏi `routes/dictation.tsx` để file đó dưới 200 dòng.
 */
import { cn } from '@/lib/utils'

const TAB_BASE = 'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors'
const TAB_ACTIVE = 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
const TAB_INACTIVE = 'border-border text-muted-foreground hover:bg-accent'

type Props = {
  onOpenHistory: () => void
}

export function DictationTabBar({ onOpenHistory }: Props) {
  return (
    <div role="tablist" aria-label="Khu luyện nghe" className="flex gap-2">
      <span role="tab" aria-selected="true" className={cn(TAB_BASE, TAB_ACTIVE)}>
        Luyện nghe
      </span>
      <button
        type="button"
        role="tab"
        aria-selected="false"
        onClick={onOpenHistory}
        className={cn(TAB_BASE, TAB_INACTIVE)}
      >
        Lịch sử
      </button>
    </div>
  )
}
