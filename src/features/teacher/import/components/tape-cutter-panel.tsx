/**
 * Cắt một băng Listening dài thành 54 file, nghe thử, rồi mới đồng ý dùng.
 *
 * Không có file nào lên bucket trước khi GV bấm đồng ý — cắt xong chỉ nằm trong RAM
 * của tab. Vì sao có bước nghe: mốc do máy suy ra từ cấu trúc đề, nhưng phép suy đó
 * dựa vào điều kiện "dò đúng 100 khoảng nghỉ", và điều kiện đó phụ thuộc từng băng.
 * Cắt lệch một chỗ ở Part 3 làm mọi câu sau lệch theo, âm thầm, tới lúc thi thật (§6).
 */
import { Scissors } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatTimecode, parseTimecode, type ListeningGroup } from '@/lib/audio-cut/cue-sheet'
import { useTapeCutter } from '../audio-cut/use-tape-cutter'

type Props = {
  groups: ListeningGroup[] | undefined
  /** Nhận 54 file đã cắt — trang nhập đề gộp vào danh sách media. */
  onAccept: (files: File[]) => void
  disabled: boolean
}

export function TapeCutterPanel({ groups, onAccept, disabled }: Props) {
  const { stage, outcome, error, cut, recutFrom, reset } = useTapeCutter(groups)
  const busy = stage.kind !== 'idle'
  const [startText, setStartText] = useState('')
  const [startError, setStartError] = useState<string | null>(null)

  return (
    <Card className="py-4">
      <CardContent className="space-y-3 px-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Scissors className="size-5" />
            Hoặc: cắt một băng dài thành 54 file
          </h2>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Chọn một file .mp3 chứa cả bài nghe. Máy dò khoảng nghỉ trả lời rồi suy ra biên
            từng nhóm câu, cắt sẵn cho bạn nghe lại. Chưa có gì được tải lên.
          </p>
        </div>

        <Input
          type="file"
          accept="audio/mpeg,.mp3"
          disabled={disabled || busy || groups === undefined}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void cut(f)
          }}
        />

        {groups === undefined && (
          <p className="text-muted-foreground text-sm">Chọn file Excel trước — tên file lấy từ cột audio_file.</p>
        )}

        {stage.kind === 'decoding' && <p className="text-sm">Đang giải mã băng… (file dài mất một lúc)</p>}
        {stage.kind === 'detecting' && <p className="text-sm">Đang dò khoảng nghỉ trả lời…</p>}
        {stage.kind === 'slicing' && (
          <p className="text-sm">
            Đang cắt {stage.done}/{stage.total}…
          </p>
        )}

        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        {outcome !== null && (
          <>
            <div
              className={
                outcome.method === 'counted'
                  ? 'bg-success-soft text-success-soft-foreground rounded-lg p-3 text-sm'
                  : 'bg-destructive/10 text-destructive rounded-lg p-3 text-sm'
              }
            >
              <p className="font-semibold">
                {outcome.method === 'counted' ? 'Suy ra từ cấu trúc đề' : 'Phỏng đoán — nghe kỹ trước khi dùng'}
              </p>
              <p className="mt-0.5">{outcome.note}</p>
            </div>

            {outcome.issues.length > 0 && (
              <div className="bg-destructive/10 text-destructive space-y-1 rounded-lg p-3 text-sm">
                <p className="font-semibold">{outcome.issues.length} chỗ đáng ngờ:</p>
                <ul className="list-inside list-disc">
                  {outcome.issues.slice(0, 6).map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            {/*
              Mặc định file 1 bắt đầu ở CÂU 1 — phần đọc yêu cầu đầu băng bị bỏ, vì nó đã là
              file riêng phát ở phần mở đầu (`_intro/directions.mp3`). Ô này chỉ dùng khi phép
              đếm ngược ra sai (ví dụ băng có lời kết sau câu 100).

              Chia section bằng `border-t`, không lồng thêm Card — cùng nguyên tắc "tối đa
              một tầng Card" áp cho trang sửa đề.
            */}
            <div className="border-border space-y-2 border-t pt-3">
              <p className="text-sm font-semibold">File đầu bắt đầu từ</p>
              <p className="text-muted-foreground text-sm">
                Đang dùng <strong>{formatTimecode(outcome.startSeconds)}</strong> — suy ra từ phép
                đếm ngược, tức chỗ câu 1 bắt đầu. Phần đọc yêu cầu trước đó đã được bỏ (nó là
                file riêng ở phần mở đầu). Chỉ nhập mốc khác nếu nghe thử thấy lệch.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={startText}
                  onChange={(e) => {
                    setStartText(e.target.value)
                    setStartError(null)
                  }}
                  placeholder={formatTimecode(outcome.startSeconds)}
                  disabled={disabled || busy}
                  className="w-28 tabular-nums"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || busy || startText.trim() === ''}
                  onClick={() => {
                    try {
                      const seconds = parseTimecode(startText)
                      setStartError(null)
                      void recutFrom(seconds)
                    } catch (err) {
                      setStartError(err instanceof Error ? err.message : String(err))
                    }
                  }}
                >
                  Cắt lại từ mốc này
                </Button>
                <span className="text-muted-foreground text-sm">dạng 1:35 hoặc 95</span>
              </div>
              {startError !== null && <p className="text-destructive text-sm">{startError}</p>}
            </div>

            <div className="border-border max-h-80 divide-y overflow-y-auto rounded-lg border">
              {outcome.pieces.map((p) => (
                <div key={p.cue.file} className="flex flex-wrap items-center gap-2 p-2 text-sm">
                  <span className="w-14 shrink-0 font-medium">Part {p.cue.part}</span>
                  <span className="w-40 shrink-0 truncate font-mono">{p.cue.file}</span>
                  <span className="text-muted-foreground w-28 shrink-0 tabular-nums">
                    {formatTimecode(p.cue.startSeconds)} · {p.seconds.toFixed(1)}s
                  </span>
                  {/* `controls` ở ĐÂY thì được — đây là trang GV, không phải trang thi. */}
                  <audio src={p.previewUrl} controls preload="none" className="h-8 min-w-48 flex-1" />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" disabled={disabled} onClick={() => onAccept(outcome.pieces.map((p) => p.file))}>
                Đồng ý, dùng {outcome.pieces.length} file này
              </Button>
              <Button type="button" variant="outline" disabled={disabled} onClick={reset}>
                Bỏ, chọn băng khác
              </Button>
              <p className="text-muted-foreground text-sm">
                Bấm đồng ý là 54 file này vào danh sách media. Ảnh Part 1/7 vẫn chọn riêng ở trên.
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
