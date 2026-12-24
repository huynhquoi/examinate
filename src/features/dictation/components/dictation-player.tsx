import type { ReactNode } from 'react'
import { ListeningPlayer } from '@/components/listening-player/listening-player'
import { MediaImage, MediaScrollPanel } from '@/components/media-scroll-panel'
import { mediaUrl } from '@/features/exam/exam-api'

const CARD = 'border-border bg-card rounded-xl border-[1.5px] p-4'

type PlayerProps = {
  audioPath: string | null
  onAudioError?: () => void
}

export function DictationPlayer({ audioPath, onAudioError }: PlayerProps) {
  return (
    <div className={CARD}>
      {audioPath === null ? (
        <p className="text-muted-foreground text-sm">Đoạn này chưa có file nghe.</p>
      ) : (
        <ListeningPlayer src={mediaUrl(audioPath)} preload="metadata" onError={onAudioError} />
      )}
    </div>
  )
}

type MediaCardProps = {
  imagePath: string | null
  onImageError?: () => void
  children: ReactNode
}

export function DictationMediaCard({ imagePath, onImageError, children }: MediaCardProps) {
  return (
    <div className={CARD}>
      {imagePath === null ? (
        children
      ) : (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <MediaScrollPanel className="md:sticky md:top-4">
            <MediaImage src={mediaUrl(imagePath)} onError={onImageError} />
          </MediaScrollPanel>
          <div className="min-w-0">{children}</div>
        </div>
      )}
    </div>
  )
}
