import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
  onPatch: (update: (current: EditableGroup) => EditableGroup) => void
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
  onPatch,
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
    <Card className={cn('py-4', dirty && 'border-destructive/60')}>
      <CardContent className="space-y-3 px-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">
          Part {group.part} · câu {range}
        </h3>
        {dirty && <span className="text-destructive text-sm font-medium">chưa lưu</span>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-2 xl:sticky xl:top-24 xl:self-start">
          <GroupMediaPanel
            examId={examId}
            group={group}
            disabled={disabled}
            dirty={dirty}
            onChange={onChange}
            onPatch={onPatch}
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
            <Button type="button" variant="outline" onClick={onReset} disabled={saving}>
              Bỏ thay đổi
            </Button>
          )}
          <Button type="button" onClick={onSave} disabled={!dirty || saving}>
            {saving ? 'Đang lưu…' : 'Lưu nhóm này'}
          </Button>
        </div>
      )}
      </CardContent>
    </Card>
  )
}
