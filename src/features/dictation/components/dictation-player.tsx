import { MediaImage } from '@/components/media-scroll-panel'
import { mediaUrl } from '@/features/exam/exam-api'
import type { DictationGroup } from '../dictation-types'

type Props = {
  group: DictationGroup
  onAudioError: () => void
}

export function DictationPlayer({ group, onAudioError }: Props) {
  return (
    <div className="border-border bg-card rounded-xl border-[1.5px] p-4">
      {group.audioPath === null ? (
        <p className="text-muted-foreground text-sm">Đoạn này chưa có file nghe.</p>
      ) : (
        <audio
          controls
          preload="metadata"
          src={mediaUrl(group.audioPath)}
          onError={onAudioError}
          className="w-full"
        >
          Trình duyệt của bạn không hỗ trợ phát audio.
        </audio>
      )}
    </div>
  )
}

export function DictationImage({ imagePath, onError }: { imagePath: string; onError: () => void }) {
  return (
    <MediaImage src={mediaUrl(imagePath)} onError={onError} />
  )
}
