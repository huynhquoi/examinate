import { useRef } from 'react'
import { Gauge, Pause, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatClock, SHORTCUT_HINT } from './player-shortcuts'
import { ListeningWaveform } from './listening-waveform'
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

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-1 sm:gap-x-3">
      <audio ref={audioRef} src={src} preload={preload} onError={onError} className="hidden" {...p.audioProps} />

      <div className="bg-muted min-w-0 rounded-xl px-3 py-1.5">
        <ListeningWaveform src={src} current={p.current} duration={p.duration} onSeek={p.seek} />
      </div>
      <Button
        type="button"
        size="icon"
        onClick={p.toggle}
        aria-label={p.playing ? 'Dừng' : 'Phát'}
        title={`Phát/Dừng (${SHORTCUT_HINT.toggle}) · lùi 3 giây (${SHORTCUT_HINT.back})`}
        aria-keyshortcuts="Alt+P"
        className="size-12 rounded-full pointer-coarse:size-12 [&_svg:not([class*='size-'])]:size-5"
      >
        {p.playing ? <Pause className="fill-current" /> : <Play className="ml-0.5 fill-current" />}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={p.cycleRate}
        aria-label={`Tốc độ ${p.rate}x, bấm để đổi`}
        title={`Đổi tốc độ (${SHORTCUT_HINT.slower} / ${SHORTCUT_HINT.faster})`}
        aria-keyshortcuts="Alt+Comma Alt+Period"
        className="h-12 min-w-[4.75rem] gap-1 rounded-full px-3 font-semibold tabular-nums"
      >
        <Gauge aria-hidden />
        {p.rate}x
      </Button>

      <div className="text-muted-foreground flex justify-between px-1 text-xs tabular-nums">
        <span>{formatClock(p.current)}</span>
        <span>{formatClock(p.duration)}</span>
      </div>
    </div>
  )
}
