import { ClipboardCheck, ListFilter } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { FilterChip } from '@/components/filter-chip'
import { STATUS_FILTERS, type ExamsFilter } from '@/features/teacher/exams/exams-schema'
import type { TablePatch, TableState } from '@/features/teacher/table/table-params'
import { TableToolbar } from '@/features/teacher/table/table-toolbar'
import type { Tag } from '@/features/teacher/use-exam-tags'
import { cn } from '@/lib/utils'

type Props = {
  state: TableState<ExamsFilter>
  onChange: (patch: TablePatch<ExamsFilter>) => void
  onSearch: (query: string) => void
  tags: Tag[]
  selectedTagIds: string[]
}

export function ExamListToolbar({ state, onChange, onSearch, tags, selectedTagIds }: Props) {
  const { status, review } = state.filters
  const setTags = (ids: string[]) => onChange({ filters: { tag: ids.join(',') } })

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <FilterChip key={f.label} active={status === f.value} onClick={() => onChange({ filters: { status: f.value } })}>
            {f.label}
          </FilterChip>
        ))}
      </div>
      <TableToolbar searchLabel="Tìm theo tên đề" query={state.q} onSearch={onSearch}>
        <DropdownMenu>
          <DropdownMenuTrigger
            type="button"
            disabled={tags.length === 0}
            className={cn(buttonVariants({ variant: 'outline', size: 'default' }))}
          >
            <ListFilter />
            Tag
            {selectedTagIds.length > 0 && (
              <span className="bg-primary-soft text-primary-soft-foreground rounded-full px-1.5 text-xs font-semibold">
                {selectedTagIds.length}
              </span>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 w-56 overflow-y-auto">
            {tags.map((tag) => (
              <DropdownMenuCheckboxItem
                key={tag.id}
                checked={selectedTagIds.includes(tag.id)}
                onCheckedChange={(checked) =>
                  setTags(checked ? [...selectedTagIds, tag.id] : selectedTagIds.filter((id) => id !== tag.id))
                }
                onSelect={(e) => e.preventDefault()}
              >
                {tag.name}
              </DropdownMenuCheckboxItem>
            ))}
            {selectedTagIds.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setTags([])}>Bỏ chọn tất cả</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant={review === null ? 'outline' : 'secondary'}
          aria-pressed={review !== null}
          onClick={() => onChange({ filters: { review: review === null ? '1' : null } })}
        >
          <ClipboardCheck />
          Cần kiểm tra
        </Button>
      </TableToolbar>
    </div>
  )
}
