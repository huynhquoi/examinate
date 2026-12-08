import { useState } from 'react'
import { MediaImage } from '@/components/media-scroll-panel'
import { mediaUrl } from '../exam-api'

type Props = {
  passages: string[]
  imagePath: string | null
  part: number
}

export function PassagePanel({ passages, imagePath, part }: Props) {
  const [imageFailed, setImageFailed] = useState(false)

  const hasPassages = passages.length > 0
  if (!hasPassages && imagePath === null) return null

  return (
    <div className="space-y-4">
      {imagePath !== null && !imageFailed && (
        <MediaImage
          src={mediaUrl(imagePath)}
          alt={`Hình minh hoạ Part ${part}`}
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      )}
      {imagePath !== null && imageFailed && (
        <p
          role="alert"
          className="border-destructive/40 bg-destructive/10 text-destructive rounded-lg border p-4 text-sm"
        >
          Không tải được hình của câu này. Thử tải lại trang — bài làm vẫn được giữ. Nếu
          vẫn không hiện, báo giáo viên.
        </p>
      )}

      {passages.map((text, i) => (
        <div key={i} className="bg-muted/40 border-border rounded-lg border p-4">
          {passages.length > 1 && (
            <p className="text-muted-foreground mb-2 text-sm font-semibold tracking-wide uppercase">
              Đoạn {i + 1}/{passages.length}
            </p>
          )}
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{text}</p>
        </div>
      ))}
    </div>
  )
}
