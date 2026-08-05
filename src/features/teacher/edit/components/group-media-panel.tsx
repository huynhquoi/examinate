/**
 * Ảnh và audio của một nhóm: xem trước, Thay, Thêm, Xoá.
 *
 * ─── AUDIO Ở ĐÂY BẬT `controls` ────────────────────────────────────────────
 *
 * Ngược hẳn với trang thi (ẩn hẳn, không tua — §6). GV phải nghe và tua được để soát
 * xem file có đúng đoạn không.
 *
 * ─── PART 5–7 KHÔNG CÓ NÚT AUDIO ───────────────────────────────────────────
 *
 * CHECK `question_groups_audio_listening_only` từ chối audio ngoài Part 1–4. Không
 * render nút thì luật tự hiển nhiên; render rồi báo lỗi sau là bắt GV thử mới biết.
 *
 * ─── XOÁ CHỈ ĐÁNH DẤU TRONG NHÁP ───────────────────────────────────────────
 *
 * File thật bị xoá bởi SERVER sau khi commit (xem `save-group-action.ts`). Bấm Xoá
 * rồi bỏ trang thì file vẫn nguyên, và đề vẫn chạy.
 */
import { useRef } from 'react'
import { ALLOWED_MEDIA_EXTS } from '../../import/allowed-media-exts'
import type { EditableGroup } from '../edit-types'
import { useMediaReplace } from '../use-media-replace'

const AUDIO_EXTS = ALLOWED_MEDIA_EXTS.filter((e) => /mp3|m4a|aac/.test(e)).join(',')
const IMAGE_EXTS = ALLOWED_MEDIA_EXTS.filter((e) => /png|jpe?g|webp/.test(e)).join(',')

const BTN = 'rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-accent'

type Props = {
  examId: string
  group: EditableGroup
  disabled: boolean
  onChange: (next: EditableGroup) => void
}

export function GroupMediaPanel({ examId, group, disabled, onChange }: Props) {
  const audioInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const { replace, busy, error } = useMediaReplace(examId)

  const canHaveAudio = group.part >= 1 && group.part <= 4

  const pick = async (file: File | undefined, kind: 'audio' | 'image') => {
    if (!file) return
    const out = await replace(file, kind)
    if (!out) return
    onChange(
      kind === 'audio'
        ? {
            ...group,
            audio_url: out.path,
            audio_duration_seconds: out.durationSeconds,
            // URL xem cũ trỏ file cũ. Xoá để không hiện nhầm bản chưa thay; lần tải
            // trang sau server sẽ ký URL mới.
            audio_view_url: null,
          }
        : { ...group, image_url: out.path, image_view_url: null },
    )
  }

  return (
    <div className="space-y-2">
      {canHaveAudio && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground w-16 shrink-0 text-xs font-medium">Audio</span>
          {group.audio_view_url ? (
            <audio controls preload="none" src={group.audio_view_url} className="h-8 min-w-0 flex-1" />
          ) : (
            <span className="text-muted-foreground flex-1 text-xs">
              {group.audio_url
                ? `Đã chọn file mới (${group.audio_duration_seconds ?? '?'}s) — bấm Lưu để áp dụng`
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
          <button
            type="button"
            className={BTN}
            disabled={disabled || busy}
            onClick={() => audioInput.current?.click()}
          >
            {group.audio_url ? 'Thay' : 'Thêm'}
          </button>
          {group.audio_url && (
            <button
              type="button"
              className={BTN}
              disabled={disabled || busy}
              onClick={() =>
                // Cả hai cột phải cùng về NULL — CHECK `audio_needs_duration` bắt cặp.
                onChange({
                  ...group,
                  audio_url: null,
                  audio_duration_seconds: null,
                  audio_view_url: null,
                })
              }
            >
              Xoá
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground w-16 shrink-0 text-xs font-medium">Ảnh</span>
        {group.image_view_url ? (
          <img
            src={group.image_view_url}
            alt={`Ảnh nhóm Part ${group.part}`}
            className="border-border max-h-32 rounded border"
          />
        ) : (
          <span className="text-muted-foreground flex-1 text-xs">
            {group.image_url ? 'Đã chọn ảnh mới — bấm Lưu để áp dụng' : 'Chưa có ảnh'}
          </span>
        )}
        <input
          ref={imageInput}
          type="file"
          accept={IMAGE_EXTS}
          className="hidden"
          onChange={(e) => void pick(e.target.files?.[0], 'image')}
        />
        <button
          type="button"
          className={BTN}
          disabled={disabled || busy}
          onClick={() => imageInput.current?.click()}
        >
          {group.image_url ? 'Thay' : 'Thêm'}
        </button>
        {group.image_url && (
          <button
            type="button"
            className={BTN}
            disabled={disabled || busy}
            onClick={() => onChange({ ...group, image_url: null, image_view_url: null })}
          >
            Xoá
          </button>
        )}
      </div>

      {busy && <p className="text-muted-foreground text-xs">Đang tải file lên…</p>}
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
