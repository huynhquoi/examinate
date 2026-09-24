/**
 * Khối "Tag" ở trang sửa đề (phase 02) — chip tag đã gán (nút × để bỏ) + Popover
 * combobox để gán tag có sẵn hoặc gõ tên mới để tạo rồi gán luôn.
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
import { useAddExamTag, useCreateTag, useExamTags, useRemoveExamTag, useTags } from '../use-exam-tags'

type Props = {
  examId: string
}

export function ExamTagEditor({ examId }: Props) {
  const examTags = useExamTags(examId)
  const allTags = useTags()
  const addTag = useAddExamTag(examId)
  const removeTag = useRemoveExamTag(examId)
  const createTag = useCreateTag()

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const assigned = examTags.data ?? []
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
    <div className="flex flex-wrap items-center gap-2">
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
        <PopoverTrigger className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
          <Plus />
          Thêm tag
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
