/**
 * Thanh action trên bảng `/teacher/exams`: tìm theo tên + lọc NHIỀU tag.
 *
 * Presentational thuần — state lọc sống ở route (tạm, rời trang là mất; không đưa lên
 * query string). Lọc tag là AND: đề phải chứa TẤT CẢ tag đã chọn — áp ở route.
 *
 * Checkbox item `preventDefault` ở `onSelect` để menu KHÔNG đóng sau mỗi lần tích,
 * chọn nhiều tag liền tay được. Trigger áp thẳng `buttonVariants` (không `asChild`) —
 * cùng lý do `exam-row.tsx`.
 */
import { ListFilter } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ExamSearchInput } from '@/features/practice/components/exam-search-input'
import type { Tag } from '@/features/teacher/use-exam-tags'
import { cn } from '@/lib/utils'

type Props = {
  query: string
  onQueryChange: (value: string) => void
  /** Tag để chọn — chỉ những tag đang gắn trên ít nhất một đề. */
  tags: Tag[]
  selectedTagIds: string[]
  onSelectedTagIdsChange: (ids: string[]) => void
}

export function ExamListToolbar({ query, onQueryChange, tags, selectedTagIds, onSelectedTagIdsChange }: Props) {
  const toggle = (tagId: string, checked: boolean) =>
    onSelectedTagIdsChange(
      checked ? [...selectedTagIds, tagId] : selectedTagIds.filter((id) => id !== tagId),
    )

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ExamSearchInput value={query} onChange={onQueryChange} />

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
              onCheckedChange={(checked) => toggle(tag.id, checked === true)}
              onSelect={(e) => e.preventDefault()}
            >
              {tag.name}
            </DropdownMenuCheckboxItem>
          ))}
          {selectedTagIds.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onSelectedTagIdsChange([])}>Bỏ chọn tất cả</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
