/**
 * Chọn file media + đối chiếu với thứ đề tham chiếu.
 *
 * Đề đầy đủ cần ~61 file (54 audio + ảnh Part 1/7). GV chọn cả thư mục một lần; panel
 * này nói rõ ba nhóm: đủ, THIẾU (đề cần mà chưa chọn), và THỪA (chọn mà đề không dùng).
 *
 * "Thừa" cũng đáng nói: nó thường nghĩa là tên file trong Excel gõ sai — `p3-q32.mp3`
 * trong thư mục nhưng Excel ghi `p3-q31.mp3`. Không hiện thì GV chỉ thấy "thiếu 1 file"
 * và đi tìm một file vốn đang nằm ngay đó.
 */
import { Upload } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ALLOWED_MEDIA_EXTS } from '../allowed-media-exts'

type Props = {
  /** Tên file GV đã chọn. */
  chosen: string[]
  /** Tên file đề tham chiếu. Rỗng khi chưa đọc Excel. */
  referenced: string[]
  missing: string[]
  durations: Record<string, number>
  measuring: { done: number; total: number } | null
  onPick: (files: File[]) => void
  onClear: () => void
  disabled: boolean
}

export function ImportMediaPanel({
  chosen,
  referenced,
  missing,
  durations,
  measuring,
  onPick,
  onClear,
  disabled,
}: Props) {
  const chosenSet = new Set(chosen)
  const referencedSet = new Set(referenced)
  const extra = referenced.length > 0 ? chosen.filter((f) => !referencedSet.has(f)) : []
  const ready = referenced.filter((f) => chosenSet.has(f))
  const totalSeconds = ready.reduce((s, f) => s + (durations[f] ?? 0), 0)

  return (
    <Card className="py-4">
      <CardContent className="space-y-3 px-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Upload className="size-5" />
            2. Chọn file audio và ảnh
          </h2>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Đề đầy đủ cần 54 file audio (một file mỗi câu ở Part 1–2, một file mỗi đoạn hội
            thoại ở Part 3–4) cộng ảnh Part 1 và Part 7. Chọn cả thư mục một lần.
            Chọn nhiều lần thì các file GỘP lại, không thay thế nhau.
          </p>
        </div>

        <Input
          type="file"
          multiple
          disabled={disabled}
          accept={ALLOWED_MEDIA_EXTS.join(',')}
          onChange={(e) => onPick([...(e.target.files ?? [])])}
        />

        {measuring !== null && (
          <p className="text-muted-foreground text-sm">
            Đang đo độ dài audio… {measuring.done}/{measuring.total}
          </p>
        )}

        {chosen.length > 0 && (
          <div className="space-y-1.5 text-sm">
            <div className="flex flex-wrap items-baseline gap-2">
              <p>
              Đã chọn <strong>{chosen.length}</strong> file
              {totalSeconds > 0 && (
                <span className="text-muted-foreground">
                  {' '}
                  · tổng audio {Math.floor(totalSeconds / 60)} phút {totalSeconds % 60} giây
                </span>
              )}
              </p>
              {/* Chọn là GỘP, nên phải có đường xoá — bằng không file chọn nhầm không bỏ được. */}
              <button
                type="button"
                disabled={disabled}
                onClick={onClear}
                className="text-muted-foreground text-sm underline disabled:opacity-50"
              >
                Bỏ hết
              </button>
            </div>

            {referenced.length > 0 && missing.length === 0 && (
              <p className="text-success-soft-foreground font-medium">
                Đủ {ready.length}/{referenced.length} file đề cần.
              </p>
            )}
          </div>
        )}

        {missing.length > 0 && (
          <div className="bg-destructive/10 text-destructive space-y-1 rounded-lg p-3 text-sm">
            <p className="font-semibold">Thiếu {missing.length} file đề đang tham chiếu:</p>
            <ul className="max-h-32 space-y-0.5 overflow-y-auto font-mono">
              {missing.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        {extra.length > 0 && (
          <div className="bg-destructive/10 text-destructive space-y-1 rounded-lg p-3 text-sm">
            <p className="font-semibold">
              {extra.length} file đã chọn nhưng đề KHÔNG dùng — thường là tên trong Excel gõ sai:
            </p>
            <ul className="max-h-32 space-y-0.5 overflow-y-auto font-mono">
              {extra.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
