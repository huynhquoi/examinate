/**
 * Một nhóm câu: media → đoạn văn/transcript → từng câu → nút Lưu.
 *
 * ĐƠN VỊ LƯU LÀ NHÓM. Group là đơn vị tự nhiên của dữ liệu — audio, ảnh, passage,
 * transcript nằm ở group; 1–4 câu nằm dưới nó. Lưu cả đề thì một lần F5 giữa chừng
 * là mất sạch; lưu từng ô thì gõ nhầm một ký tự đã ghi vào DB.
 */
import { cn } from '@/lib/utils'
import type { EditableGroup, EditableQuestion } from '../edit-types'
import { GroupMediaPanel } from './group-media-panel'
import { GroupPassagesPanel } from './group-passages-panel'
import { QuestionEditCard } from './question-edit-card'

type Props = {
  examId: string
  group: EditableGroup
  dirty: boolean
  saving: boolean
  disabled: boolean
  onChange: (next: EditableGroup) => void
  onSave: () => void
  onReset: () => void
  registerRef: (questionNo: number, el: HTMLElement | null) => void
}

export function GroupEditCard({
  examId,
  group,
  dirty,
  saving,
  disabled,
  onChange,
  onSave,
  onReset,
  registerRef,
}: Props) {
  const nos = group.questions.map((q) => q.question_no)
  const range = nos.length > 1 ? `${Math.min(...nos)}–${Math.max(...nos)}` : String(nos[0] ?? '?')

  const replaceQuestion = (next: EditableQuestion) =>
    onChange({
      ...group,
      questions: group.questions.map((q) => (q.id === next.id ? next : q)),
    })

  return (
    <section
      className={cn(
        'border-border bg-card space-y-3 rounded-xl border p-4',
        dirty && 'border-amber-500/60',
      )}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">
          Part {group.part} · câu {range}
        </h3>
        {dirty && <span className="text-xs font-medium text-amber-700 dark:text-amber-400">chưa lưu</span>}
      </div>

      {/*
        HAI CỘT, cùng cách trang thi bày: bên trái là NGỮ CẢNH (băng, ảnh, đoạn văn) —
        thứ đọc một lần rồi để đó; bên phải là CÂU và ĐÁP ÁN — thứ mắt chạy qua chạy
        lại. Xếp dọc thì soát một nhóm Part 7 phải cuộn qua cả bài đọc mới tới câu, rồi
        cuộn ngược lên để đối chiếu.

        Cột trái DÍNH khi cuộn: nhóm Part 3/4 có 3 câu, Part 7 có tới 5 — đoạn văn phải
        còn trên màn hình trong lúc đọc câu cuối.
      */}
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-2 xl:sticky xl:top-24 xl:self-start">
          <GroupMediaPanel
            examId={examId}
            group={group}
            disabled={disabled}
            dirty={dirty}
            onChange={onChange}
          />
          <GroupPassagesPanel group={group} disabled={disabled} onChange={onChange} />
        </div>

        <div className="space-y-2">
          {group.questions.map((q) => (
            <QuestionEditCard
              key={q.id}
              question={q}
              disabled={disabled}
              onChange={replaceQuestion}
              registerRef={registerRef}
            />
          ))}
        </div>
      </div>

      {!disabled && (
        <div className="flex flex-wrap justify-end gap-2">
          {dirty && (
            <button
              type="button"
              onClick={onReset}
              disabled={saving}
              className="border-border rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent"
            >
              Bỏ thay đổi
            </button>
          )}
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || saving}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-semibold',
              'bg-primary text-primary-foreground hover:bg-primary/90',
              'disabled:bg-muted disabled:text-muted-foreground',
            )}
          >
            {saving ? 'Đang lưu…' : 'Lưu nhóm này'}
          </button>
        </div>
      )}
    </section>
  )
}
