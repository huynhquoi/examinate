import { useRef } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListeningPlayerLoopControls } from './listening-player-loop-controls'
import { formatClock, PLAYBACK_RATES, SHORTCUT_HINT, SKIP_BACK_SECONDS } from './player-shortcuts'
import { useListeningPlayer } from './use-listening-player'

type Props = {
  src: string
  preload?: 'none' | 'metadata'
  durationHint?: number
  onError?: () => void
}

export function ListeningPlayer({ src, preload = 'metadata', durationHint, onError }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const p = useListeningPlayer(audioRef, src, durationHint)
  const max = p.duration > 0 ? p.duration : 0

  return (
    <div className="space-y-2">
      <audio ref={audioRef} src={src} preload={preload} onError={onError} className="hidden" {...p.audioProps} />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="icon"
          onClick={p.toggle}
          aria-label={p.playing ? 'Dừng' : 'Phát'}
          title={`Phát/Dừng (${SHORTCUT_HINT.toggle})`}
          aria-keyshortcuts="Alt+P"
        >
          {p.playing ? <Pause /> : <Play />}
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={p.back}
          aria-label={`Lùi ${SKIP_BACK_SECONDS} giây`}
          title={`Lùi ${SKIP_BACK_SECONDS}s (${SHORTCUT_HINT.back})`}
          aria-keyshortcuts="Alt+J"
        >
          <RotateCcw />
        </Button>
        <span className="text-muted-foreground w-24 shrink-0 text-sm tabular-nums">
          {formatClock(p.current)} / {formatClock(p.duration)}
        </span>
        <input
          type="range"
          min={0}
          max={max}
          step={0.1}
          value={Math.min(p.current, max)}
          disabled={max === 0}
          onChange={(e) => p.seek(Number(e.target.value))}
          aria-label="Thanh tua audio"
          aria-valuetext={`${formatClock(p.current)} trên ${formatClock(p.duration)}`}
          className="accent-primary min-w-0 flex-1 cursor-pointer pointer-coarse:h-11"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1.5" role="group" aria-label="Tốc độ phát">
          {PLAYBACK_RATES.map((r) => (
            <Button
              key={r}
              type="button"
              size="sm"
              variant={p.rate === r ? 'secondary' : 'outline'}
              aria-pressed={p.rate === r}
              onClick={() => p.setRate(r)}
              title={`Tốc độ ${r}x (${SHORTCUT_HINT.slower} / ${SHORTCUT_HINT.faster} để đổi nấc)`}
            >
              {r}x
            </Button>
          ))}
        </div>
        <ListeningPlayerLoopControls loop={p.loop} onSetA={p.setA} onSetB={p.setB} onClear={p.clearLoop} />
      </div>
    </div>
  )
}
