/**
 * Chip tag đã gán (nút × để bỏ) + Popover combobox để gán tag có sẵn hoặc gõ tên mới
 * để tạo rồi gán luôn.
 *
 * Nhận `assigned` qua props, KHÔNG tự fetch: bảng `/teacher/exams` đã có tag của mọi
 * đề từ `useExams()` — tự gọi `useExamTags(examId)` ở đây thì N dòng là N query. Trang
 * sửa đề đi qua wrapper `ExamTagEditor` (tự fetch một đề).
 *
 * `PopoverTrigger` áp thẳng `buttonVariants` (KHÔNG `<Button asChild>`) — cùng lý do
 * `exam-row.tsx`: `button.tsx` bị đóng băng, không `forwardRef`, Radix `asChild` vỡ.
 */
import { useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { type Tag, useAddExamTag, useCreateTag, useRemoveExamTag, useTags } from '../use-exam-tags'

type Props = {
  examId: string
  assigned: Tag[]
  /** Trigger chỉ là icon "+" (dòng bảng) thay vì nút "Thêm tag" đầy đủ. */
  compact?: boolean
}

export function ExamTagChips({ examId, assigned, compact = false }: Props) {
  const allTags = useTags()
  const addTag = useAddExamTag(examId)
  const removeTag = useRemoveExamTag(examId)
  const createTag = useCreateTag()

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const assignedIds = useMemo(() => new Set(assigned.map((t) => t.id)), [assigned])

  const trimmed = query.trim()
  const suggestions = (allTags.data ?? []).filter(
    (t) => !assignedIds.has(t.id) && (trimmed.length === 0 || t.name.toLowerCase().includes(trimmed.toLowerCase())),
  )
  const exactMatch = (allTags.data ?? []).find((t) => t.name.toLowerCase() === trimmed.toLowerCase())

  const assign = (tagId: string) => {
    addTag.mutate(tagId)
    setQuery('')
    setOpen(false)
  }

  const createAndAssign = () => {
    if (trimmed.length === 0) return
    createTag.mutate(trimmed, {
      onSuccess: (tag) => assign(tag.id),
    })
  }

  const onEnter = () => {
    if (trimmed.length === 0) return
    if (exactMatch) {
      if (!assignedIds.has(exactMatch.id)) assign(exactMatch.id)
      else {
        setQuery('')
        setOpen(false)
      }
      return
    }
    createAndAssign()
  }

  return (
    <div className={cn('flex flex-wrap items-center', compact ? 'gap-1.5' : 'gap-2')}>
      {assigned.map((tag) => (
        <Badge key={tag.id} variant="muted" className="gap-1 pr-1">
          {tag.name}
          <button
            type="button"
            onClick={() => removeTag.mutate(tag.id)}
            aria-label={`Bỏ tag ${tag.name}`}
            className="hover:text-foreground rounded-full"
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={compact ? 'Thêm tag' : undefined}
          className={cn(
            compact
              ? buttonVariants({ variant: 'ghost', size: 'icon-xs' })
              : buttonVariants({ variant: 'outline', size: 'sm' }),
          )}
        >
          <Plus />
          {!compact && 'Thêm tag'}
        </PopoverTrigger>
        <PopoverContent className="w-64 space-y-2 p-2" align="start">
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm hoặc tạo tag mới…"
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onEnter()
              }
            }}
          />

          <div className="max-h-48 space-y-0.5 overflow-y-auto">
            {suggestions.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => assign(tag.id)}
                className="hover:bg-accent w-full rounded-md px-2 py-1.5 text-left text-sm"
              >
                {tag.name}
              </button>
            ))}

            {trimmed.length > 0 && !exactMatch && (
              <button
                type="button"
                onClick={createAndAssign}
                disabled={createTag.isPending}
                className="hover:bg-accent w-full rounded-md px-2 py-1.5 text-left text-sm font-medium"
              >
                Tạo tag “{trimmed}”
              </button>
            )}

            {suggestions.length === 0 && trimmed.length === 0 && (
              <p className="text-muted-foreground px-2 py-1.5 text-sm">Không còn tag nào để gán.</p>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
