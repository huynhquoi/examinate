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
 */
import { cn } from '@/lib/utils'
import type { EditableGroup } from '../edit-types'

export type EditStatus = 'clean' | 'dirty' | 'saved'

const SQUARE: Record<EditStatus, string> = {
  clean: 'bg-muted border-border text-muted-foreground',
  dirty: 'bg-amber-500/15 border-amber-500/60 text-amber-800 dark:text-amber-300',
  saved: 'bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-300',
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
    <div className="border-border bg-card space-y-3 rounded-xl border p-3">
      <div>
        <p className="text-sm font-semibold">Danh sách câu</p>
        <p className="text-muted-foreground text-xs">
          {dirtyCount > 0 ? `${dirtyCount} nhóm chưa lưu` : 'Không có thay đổi chưa lưu'} · bấm để
          tới câu đó
        </p>
      </div>

      {parts.map((part) => (
        <div key={part} className="space-y-1.5">
          <p
            className={cn(
              'text-xs font-medium',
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
                    'h-8 w-8 rounded border text-xs font-medium tabular-nums',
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
          <span key={status} className="text-muted-foreground flex items-center gap-1 text-xs">
            <span className={cn('inline-block h-3 w-3 rounded border', SQUARE[status])} />
            {STATUS_TEXT[status]}
          </span>
        ))}
      </div>
    </div>
  )
}
