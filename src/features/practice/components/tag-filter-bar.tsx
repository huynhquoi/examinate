import { FilterChip } from '@/components/filter-chip'
import type { PracticeTag } from '../practice-types'

type Props = {
  tags: PracticeTag[]
  activeTagId: string | null
  onChange: (tagId: string | null) => void
}

export function TagFilterBar({ tags, activeTagId, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Lọc theo tag"
      className="flex min-w-0 gap-2 max-sm:-mx-6 max-sm:w-[calc(100%+3rem)] max-sm:overflow-x-auto max-sm:px-6 max-sm:[scrollbar-width:none] sm:flex-wrap"
    >
      <FilterChip active={activeTagId === null} onClick={() => onChange(null)}>
        Tất cả
      </FilterChip>
      {tags.map((tag) => (
        <FilterChip key={tag.id} active={activeTagId === tag.id} onClick={() => onChange(tag.id)}>
          {tag.name}
        </FilterChip>
      ))}
    </div>
  )
}
