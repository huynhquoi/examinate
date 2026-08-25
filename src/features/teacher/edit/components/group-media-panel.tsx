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
  /** Nhóm còn thay đổi chưa lưu — quyết định câu chữ mô tả file mới chọn. */
  dirty: boolean
  onChange: (next: EditableGroup) => void
}

/**
 * Mô tả file khi CHƯA có URL để nghe/xem.
 *
 * Thay file xong thì `*_view_url` về null (URL cũ trỏ file cũ), và sau khi Lưu thì bản
 * đã lưu cũng mang null đó — server chỉ ký URL mới ở lần tải trang sau. Dùng chung một
 * câu cho cả hai trạng thái là nói dối một nửa: sau khi lưu mà vẫn giục "bấm Lưu" thì
 * GV tưởng chưa lưu được.
 */
const mediaHint = (dirty: boolean, what: string) =>
  dirty ? `Đã chọn ${what} mới — bấm Lưu để áp dụng` : `Đã lưu — tải lại trang để ${what === 'audio' ? 'nghe' : 'xem'} thử`

export function GroupMediaPanel({ examId, group, disabled, dirty, onChange }: Props) {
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
            audio_path: null,
          }
        : { ...group, image_url: out.path, image_path: null },
    )
  }

  return (
    <div className="space-y-2">
      {canHaveAudio && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground w-16 shrink-0 text-sm font-medium">Audio</span>
          {group.audio_path ? (
            <>
              {/*
                `preload="metadata"` chứ không `none`: GV cần thấy ĐỘ DÀI ngay để biết
                file có đúng đoạn không. Vài KB mỗi file, và trang lọc theo part nên
                nhiều nhất là 25 file cùng lúc — khác hẳn trang thi (ở đó `none` là để
                không kéo 21 MB trước khi bấm Bắt đầu).
              */}
              <audio
                controls
                preload="metadata"
                src={mediaUrl(group.audio_path)}
                className="h-8 min-w-0 flex-1"
              />
              {/*
                Con số trong DB, không phải con số player đọc ra. ĐÂY mới là thứ quyết
                định timeline bài nghe (§6) — lệch nhau nghĩa là import sai, và chỉ thấy
                được khi bày cả hai cạnh nhau.
              */}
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
                // Cả hai cột phải cùng về NULL — CHECK `audio_needs_duration` bắt cặp.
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
