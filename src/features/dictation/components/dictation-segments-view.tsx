import { Inbox } from 'lucide-react'
import { FilterChip } from '@/components/filter-chip'
import { NumericPagination } from '@/components/numeric-pagination'
import { Card, CardContent } from '@/components/ui/card'
import type { DictationSegment } from '../dictation-types'
import { DictationSegmentCard } from './dictation-segment-card'

const PART_FILTERS = [1, 2, 3, 4]

type Props = {
  segments: DictationSegment[]
  part: number | null
  unattemptedOnly: boolean
  onPartChange: (part: number | null) => void
  onUnattemptedChange: (next: boolean) => void
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onOpen: (segment: DictationSegment) => void
}

export function DictationSegmentsView({
  segments,
  part,
  unattemptedOnly,
  onPartChange,
  onUnattemptedChange,
  page,
  pageSize,
  total,
  onPageChange,
  onOpen,
}: Props) {
  const filtered = part !== null || unattemptedOnly

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Lọc theo Part" className="flex flex-wrap gap-2">
          <FilterChip active={part === null} onClick={() => onPartChange(null)}>
            Tất cả
          </FilterChip>
          {PART_FILTERS.map((p) => (
            <FilterChip key={p} active={part === p} onClick={() => onPartChange(p)}>
              Part {p}
            </FilterChip>
          ))}
        </div>
        <FilterChip
          role="switch"
          aria-checked={unattemptedOnly}
          active={unattemptedOnly}
          onClick={() => onUnattemptedChange(!unattemptedOnly)}
        >
          Chỉ đoạn chưa làm
        </FilterChip>
      </div>

      {segments.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-2 text-center">
            <Inbox className="text-muted-foreground size-6" />
            <p className="text-muted-foreground text-sm">
              {filtered ? 'Không có đoạn nào khớp bộ lọc.' : 'Chưa có đoạn nghe nào.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {segments.map((s) => (
            <DictationSegmentCard key={s.groupId} segment={s} onOpen={onOpen} />
          ))}
        </div>
      )}

      <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
    </div>
  )
}
