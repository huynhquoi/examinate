import { useEffect, useState } from 'react'
import { Flame, Layers, Search } from 'lucide-react'
import { FilterChip } from '@/components/filter-chip'
import { Input } from '@/components/ui/input'
import { VocabFilterSelect } from '@/features/vocab/components/vocab-filter-select'
import { BOOK_LEVELS, MIN_TESTS_CHOICES, QUERY_MAX } from '../book-filter-params'
import type { BookFacets, BookFilter } from '../vocab-books-types'

const SEARCH_DEBOUNCE_MS = 300

const PART_OPTIONS = [
  { value: '', label: 'Tất cả Part' },
  ...[1, 2, 3, 4, 5, 6, 7].map((p) => ({ value: String(p), label: `Part ${p}` })),
]
const TESTS_OPTIONS = [
  { value: '', label: 'Mọi tần suất' },
  ...MIN_TESTS_CHOICES.map((t) => ({ value: String(t), label: `Từ hay gặp: ≥ ${t} đề` })),
]

type Props = {
  filter: BookFilter
  facets: BookFacets
  onChange: (patch: Partial<BookFilter>) => void
}

export function BookFiltersBar({ filter, facets, onChange }: Props) {
  const { q, levels } = filter
  const [input, setInput] = useState(q)

  // Only an outside change of the query (Back, "Bỏ lọc") resets the box; typing keeps its trailing space.
  useEffect(() => setInput((cur) => (cur.trim() === q ? cur : q)), [q])
  useEffect(() => {
    if (input.trim() === q) return
    const timer = window.setTimeout(() => onChange({ q: input.trim() }), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [input, q, onChange])

  const toggleLevel = (level: string) =>
    onChange({ levels: levels.includes(level) ? levels.filter((l) => l !== level) : [...levels, level] })

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            type="search"
            value={input}
            maxLength={QUERY_MAX}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tìm từ hoặc nghĩa..."
            aria-label="Tìm từ trong sổ"
            className="bg-card h-10 rounded-xl pl-9 pointer-coarse:h-11"
          />
        </div>
        {facets.part && (
          <VocabFilterSelect
            icon={Layers}
            label="Lọc theo Part"
            value={filter.part === null ? '' : String(filter.part)}
            onChange={(v) => onChange({ part: v === '' ? null : Number(v) })}
            options={PART_OPTIONS}
            className="sm:w-40"
          />
        )}
        {facets.tests && (
          <VocabFilterSelect
            icon={Flame}
            label="Lọc từ hay gặp"
            value={filter.minTests === null ? '' : String(filter.minTests)}
            onChange={(v) => onChange({ minTests: v === '' ? null : Number(v) })}
            options={TESTS_OPTIONS}
            className="sm:w-56"
          />
        )}
      </div>
      {facets.level && (
        <div role="group" aria-label="Lọc theo cấp độ" className="flex flex-wrap gap-2">
          {BOOK_LEVELS.map((level) => (
            <FilterChip
              key={level}
              role={undefined}
              aria-selected={undefined}
              aria-pressed={levels.includes(level)}
              active={levels.includes(level)}
              onClick={() => toggleLevel(level)}
            >
              {level}
            </FilterChip>
          ))}
        </div>
      )}
    </div>
  )
}
