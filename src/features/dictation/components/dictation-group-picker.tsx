/**
 * Danh sách thẻ đoạn Listening (Part 1-4) của một đề. `groups` đã tới đây theo
 * thứ tự `(part, order_index)` từ server (phase 02) — đánh số hiển thị LẠI TỪ 1
 * trong MỖI part (không phải `order_index` toàn cục), nên duyệt tuần tự và đếm
 * riêng theo `part` là đủ, không cần sort lại.
 *
 * Không có badge "đã luyện" — dữ liệu đó không tồn tại trong `DictationGroup`
 * (không có bảng nào theo dõi tiến độ luyện dictation per-group). Thêm cờ đó sẽ
 * là logic mới ngoài phạm vi restyle của phase này.
 */
import { Headphones, Inbox } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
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
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-2 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">Đề này chưa có transcript phần nghe.</p>
        </CardContent>
      </Card>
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
            className="block w-full text-left"
          >
            <Card className="hover:border-primary flex-row items-center justify-between gap-4 p-4 transition-colors">
              <div className="flex items-center gap-2">
                <Badge variant="listening">Part {group.part}</Badge>
                <span className="font-medium">
                  {partLabel(group.part)} {seq}
                </span>
              </div>
              <span className="text-muted-foreground flex items-center gap-2 text-sm">
                <Headphones className="size-4" />
                {formatDuration(group.audioDurationSeconds)}
              </span>
            </Card>
          </button>
        )
      })}
    </div>
  )
}
