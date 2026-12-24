import { FilterChip } from '@/components/filter-chip'
import type { PracticeTag } from '../practice-types'

type Props = {
  tags: PracticeTag[]
  activeTagId: string | null
  onChange: (tagId: string | null) => void
}

export function TagFilterBar({ tags, activeTagId, onChange }: Props) {
  // Tags with no visible exam are hidden, except the selected one so it can still be cleared.
  const shown = tags.filter((tag) => tag.examCount !== 0 || tag.id === activeTagId)

  return (
    <div
      role="tablist"
      aria-label="Lọc theo tag"
      className="flex min-w-0 gap-2 max-sm:-mx-6 max-sm:w-[calc(100%+3rem)] max-sm:overflow-x-auto max-sm:px-6 max-sm:[scrollbar-width:none] sm:flex-wrap"
    >
      <FilterChip active={activeTagId === null} onClick={() => onChange(null)}>
        Tất cả
      </FilterChip>
      {shown.map((tag) => (
        <FilterChip key={tag.id} active={activeTagId === tag.id} onClick={() => onChange(tag.id)}>
          {tag.name}
          {tag.examCount !== undefined && (
            <span className="ml-1 tabular-nums"> · {tag.examCount}</span>
          )}
        </FilterChip>
      ))}
    </div>
  )
}
