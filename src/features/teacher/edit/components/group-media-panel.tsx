import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { mediaUrl } from '@/features/exam/exam-api'
import { ALLOWED_MEDIA_EXTS } from '../../import/allowed-media-exts'
import type { EditableGroup } from '../edit-types'
import { useMediaReplace } from '../use-media-replace'

const AUDIO_EXTS = ALLOWED_MEDIA_EXTS.filter((e) => /mp3|m4a|aac/.test(e)).join(',')
const IMAGE_EXTS = ALLOWED_MEDIA_EXTS.filter((e) => /png|jpe?g|webp/.test(e)).join(',')

type Props = {
  examId: string
  group: EditableGroup
  disabled: boolean
  dirty: boolean
  onChange: (next: EditableGroup) => void
  onPatch: (update: (current: EditableGroup) => EditableGroup) => void
}

const mediaHint = (dirty: boolean, what: string) =>
  dirty ? `Đã chọn ${what} mới — bấm Lưu để áp dụng` : `Đã lưu — tải lại trang để ${what === 'audio' ? 'nghe' : 'xem'} thử`

export function GroupMediaPanel({ examId, group, disabled, dirty, onChange, onPatch }: Props) {
  const audioInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const { replace, busy, error } = useMediaReplace(examId)

  const canHaveAudio = group.part >= 1 && group.part <= 4

  const pick = async (file: File | undefined, kind: 'audio' | 'image') => {
    if (!file) return
    const out = await replace(file, kind)
    if (!out) return
    // Patch the latest draft: the teacher may have typed while the file was uploading.
    onPatch((current) =>
      kind === 'audio'
        ? {
            ...current,
            audio_url: out.path,
            audio_duration_seconds: out.durationSeconds,
            audio_path: null,
          }
        : { ...current, image_url: out.path, image_path: null },
    )
  }

  return (
    <div className="space-y-2">
      {canHaveAudio && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground w-16 shrink-0 text-sm font-medium">Audio</span>
          {group.audio_path ? (
            <>
              <audio
                controls
                preload="metadata"
                src={mediaUrl(group.audio_path)}
                className="h-8 min-w-0 flex-1"
              />
              <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
                {group.audio_duration_seconds ?? '?'}s
              </span>
            </>
          ) : (
            <span className="text-muted-foreground flex-1 text-sm">
              {group.audio_url
                ? `${mediaHint(dirty, 'audio')} (${group.audio_duration_seconds ?? '?'}s)`
                : 'Chưa có audio'}
            </span>
          )}
          <input
            ref={audioInput}
            type="file"
            accept={AUDIO_EXTS}
            className="hidden"
            onChange={(e) => void pick(e.target.files?.[0], 'audio')}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={() => audioInput.current?.click()}
          >
            {group.audio_url ? 'Thay' : 'Thêm'}
          </Button>
          {group.audio_url && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || busy}
              onClick={() =>
                onChange({
                  ...group,
                  audio_url: null,
                  audio_duration_seconds: null,
                  audio_path: null,
                })
              }
            >
              Xoá
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground w-16 shrink-0 text-sm font-medium">Ảnh</span>
        {group.image_path ? (
          <img
            src={mediaUrl(group.image_path)}
            alt={`Ảnh nhóm Part ${group.part}`}
            className="border-border max-h-32 rounded border"
          />
        ) : (
          <span className="text-muted-foreground flex-1 text-sm">
            {group.image_url ? mediaHint(dirty, 'ảnh') : 'Chưa có ảnh'}
          </span>
        )}
        <input
          ref={imageInput}
          type="file"
          accept={IMAGE_EXTS}
          className="hidden"
          onChange={(e) => void pick(e.target.files?.[0], 'image')}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || busy}
          onClick={() => imageInput.current?.click()}
        >
          {group.image_url ? 'Thay' : 'Thêm'}
        </Button>
        {group.image_url && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={() => onChange({ ...group, image_url: null, image_path: null })}
          >
            Xoá
          </Button>
        )}
      </div>

      {busy && <p className="text-muted-foreground text-sm">Đang tải file lên…</p>}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  )
}
