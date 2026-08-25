/**
 * Lưới câu bên trái trang sửa. Tô theo TRẠNG THÁI SỬA, không phải đúng/sai.
 *
 * ─── VÌ SAO KHÔNG DÙNG LẠI `review-navigator.tsx` ──────────────────────────
 *
 * Nó phân loại theo `reviewStatus` (đúng / sai / gửi muộn / bỏ trống) — bốn trạng
 * thái của một BÀI LÀM. Ở đây ba trạng thái của một lần SỬA. Cùng hình dạng lưới,
 * khác hẳn ý nghĩa; nhét cả hai vào một component là một prop `mode` rồi hai nhánh
 * màu trong cùng một file.
 *
 * ─── MÀU KHÔNG PHẢI TÍN HIỆU DUY NHẤT ─────────────────────────────────────
 *
 * 8% nam giới mù màu đỏ-lục. Mỗi ô có `title` + `aria-label` nói rõ bằng CHỮ, và chú
 * giải bên dưới cũng bằng chữ — cùng nguyên tắc đã dùng ở trang xem lại.
 *
 * ─── BA TRẠNG THÁI → BA VARIANT SẴN CÓ ─────────────────────────────────────
 *
 * `clean` (chưa sửa) → trung tính (`muted`), `dirty` (chưa lưu) → `destructive` (đây
 * là "cảnh báo" theo bảng ánh xạ badge của `design-usage.md`, không phải "lỗi"),
 * `saved` (vừa lưu) → `success`.
 */
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { EditableGroup } from '../edit-types'

export type EditStatus = 'clean' | 'dirty' | 'saved'

const SQUARE: Record<EditStatus, string> = {
  clean: 'bg-muted border-border text-muted-foreground',
  dirty: 'bg-destructive/15 border-destructive/60 text-destructive',
  saved: 'bg-success-soft border-success-soft-border text-success-soft-foreground',
}

const STATUS_TEXT: Record<EditStatus, string> = {
  clean: 'chưa sửa',
  dirty: 'đã sửa, CHƯA LƯU',
  saved: 'vừa lưu',
}

const LEGEND: EditStatus[] = ['clean', 'dirty', 'saved']

type Props = {
  groups: EditableGroup[]
  /** groupId → trạng thái. Nhóm không có trong map coi như `clean`. */
  statusByGroup: Map<string, EditStatus>
  currentPart: number | null
  onJump: (questionNo: number) => void
}

export function EditNavigator({ groups, statusByGroup, currentPart, onJump }: Props) {
  const parts = [...new Set(groups.map((g) => g.part))].sort((a, b) => a - b)
  const dirtyCount = [...statusByGroup.values()].filter((s) => s === 'dirty').length

  return (
    <Card className="py-4">
      <CardContent className="space-y-3 px-4">
      <div>
        <p className="text-sm font-semibold">Danh sách câu</p>
        <p className="text-muted-foreground text-sm">
          {dirtyCount > 0 ? `${dirtyCount} nhóm chưa lưu` : 'Không có thay đổi chưa lưu'} · bấm để
          tới câu đó
        </p>
      </div>

      {parts.map((part) => (
        <div key={part} className="space-y-1.5">
          <p
            className={cn(
              'text-sm font-medium',
              part === currentPart ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            Part {part}
          </p>
          <div className="flex flex-wrap gap-1">
            {groups
              .filter((g) => g.part === part)
              .flatMap((g) =>
                g.questions.map((q) => ({ q, status: statusByGroup.get(g.id) ?? 'clean' })),
              )
              .sort((a, b) => a.q.question_no - b.q.question_no)
              .map(({ q, status }) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onJump(q.question_no)}
                  title={`Câu ${q.question_no} — ${STATUS_TEXT[status]}`}
                  aria-label={`Câu ${q.question_no}, ${STATUS_TEXT[status]}`}
                  className={cn(
                    'h-8 w-8 rounded border text-sm font-medium tabular-nums',
                    'hover:ring-ring transition-shadow hover:ring-2',
                    SQUARE[status],
                  )}
                >
                  {q.question_no}
                </button>
              ))}
          </div>
        </div>
      ))}

      <div className="border-border flex flex-wrap gap-x-3 gap-y-1 border-t pt-2">
        {LEGEND.map((status) => (
          <span key={status} className="text-muted-foreground flex items-center gap-1 text-sm">
            <span className={cn('inline-block h-3 w-3 rounded border', SQUARE[status])} />
            {STATUS_TEXT[status]}
          </span>
        ))}
      </div>
      </CardContent>
    </Card>
  )
}
