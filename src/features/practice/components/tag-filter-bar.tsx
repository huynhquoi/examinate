/**
 * Thanh lọc tag trên hub (phase 02) — CHỌN MỘT tag hoặc "Tất cả", không multi-select
 * (Requirements: "hub lọc đúng một tag hoặc 'Tất cả'"). Presentational thuần: nhận
 * `tags` đã tải sẵn từ hub, không tự fetch.
 */
import { cn } from '@/lib/utils'
import type { PracticeTag } from '../practice-types'

type Props = {
  tags: PracticeTag[]
  /** `null` = "Tất cả". */
  activeTagId: string | null
  onChange: (tagId: string | null) => void
}

const CHIP_BASE =
  'rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors'
const CHIP_ACTIVE = 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
const CHIP_INACTIVE = 'border-border text-muted-foreground hover:bg-accent'

export function TagFilterBar({ tags, activeTagId, onChange }: Props) {
  return (
    <div role="tablist" aria-label="Lọc theo tag" className="flex flex-wrap gap-2">
      <button
        type="button"
        role="tab"
        aria-selected={activeTagId === null}
        onClick={() => onChange(null)}
        className={cn(CHIP_BASE, activeTagId === null ? CHIP_ACTIVE : CHIP_INACTIVE)}
      >
        Tất cả
      </button>
      {tags.map((tag) => (
        <button
          key={tag.id}
          type="button"
          role="tab"
          aria-selected={activeTagId === tag.id}
          onClick={() => onChange(tag.id)}
          className={cn(CHIP_BASE, activeTagId === tag.id ? CHIP_ACTIVE : CHIP_INACTIVE)}
        >
          {tag.name}
        </button>
      ))}
    </div>
  )
}
