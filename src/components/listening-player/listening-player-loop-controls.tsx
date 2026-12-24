import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatClock, SHORTCUT_HINT, type Loop } from './player-shortcuts'

type Props = { loop: Loop; onSetA: () => void; onSetB: () => void; onClear: () => void }

export function ListeningPlayerLoopControls({ loop, onSetA, onSetB, onClear }: Props) {
  const active = loop.a !== null && loop.b !== null
  return (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant={loop.a !== null ? 'secondary' : 'outline'}
        onClick={onSetA}
        title={`Đặt điểm A (${SHORTCUT_HINT.setA})`}
        aria-keyshortcuts="Alt+A"
      >
        A
      </Button>
      <Button
        type="button"
        size="sm"
        variant={loop.b !== null ? 'secondary' : 'outline'}
        onClick={onSetB}
        disabled={loop.a === null}
        title={`Đặt điểm B (${SHORTCUT_HINT.setB})`}
        aria-keyshortcuts="Alt+B"
      >
        B
      </Button>
      {loop.a !== null && (
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          onClick={onClear}
          aria-label="Xoá lặp A-B"
          title={`Xoá lặp (${SHORTCUT_HINT.clearLoop})`}
          aria-keyshortcuts="Alt+X"
        >
          <X />
        </Button>
      )}
      {active && (
        <span className="text-muted-foreground text-xs tabular-nums">
          Lặp {formatClock(loop.a ?? 0)} → {formatClock(loop.b ?? 0)}
        </span>
      )}
    </div>
  )
}
