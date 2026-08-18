/**
 * Danh sách thẻ đoạn Listening (Part 1-4) của một đề. `groups` đã tới đây theo
 * thứ tự `(part, order_index)` từ server (phase 02) — đánh số hiển thị LẠI TỪ 1
 * trong MỖI part (không phải `order_index` toàn cục), nên duyệt tuần tự và đếm
 * riêng theo `part` là đủ, không cần sort lại.
 */
import type { DictationGroup } from '../dictation-types'

type Props = {
  groups: DictationGroup[]
  onSelectGroup: (group: DictationGroup) => void
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function partLabel(part: number): string {
  switch (part) {
    case 1:
      return 'Câu'
    case 2:
      return 'Câu hỏi'
    case 3:
      return 'Đoạn hội thoại'
    default:
      return 'Bài nói'
  }
}

export function DictationGroupPicker({ groups, onSelectGroup }: Props) {
  if (groups.length === 0) {
    return (
      <p className="border-border bg-card text-muted-foreground rounded-xl border p-4 text-center text-sm">
        Đề này chưa có transcript phần nghe.
      </p>
    )
  }

  const seenPerPart = new Map<number, number>()

  return (
    <div className="space-y-2">
      {groups.map((group) => {
        const seq = (seenPerPart.get(group.part) ?? 0) + 1
        seenPerPart.set(group.part, seq)
        return (
          <button
            key={group.id}
            type="button"
            onClick={() => onSelectGroup(group)}
            className="border-border bg-card hover:bg-accent hover:border-primary flex w-full items-center justify-between rounded-lg border p-4 text-left transition-colors"
          >
            <span className="font-medium">
              Part {group.part} · {partLabel(group.part)} {seq}
            </span>
            <span className="text-muted-foreground text-sm">
              {formatDuration(group.audioDurationSeconds)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
