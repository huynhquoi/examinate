import { useEffect, useState } from 'react'
import { ArrowUpDown, Layers, Search, Tag } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { STATUS_LABEL } from '../vocab-format'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabDeckSummary, type VocabSort, type VocabStatus } from '../vocab-types'
import { VocabFilterSelect } from './vocab-filter-select'

const SEARCH_DEBOUNCE_MS = 300
const ALL_STATUS = 'all'

const STATUS_OPTIONS = [
  { value: ALL_STATUS, label: 'Tất cả trạng thái' },
  ...(['due', 'learning', 'remembered'] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
]
const SORT_OPTIONS: ReadonlyArray<{ value: VocabSort; label: string }> = [
  { value: 'due', label: 'Đến hạn sớm nhất' },
  { value: 'recent', label: 'Mới thêm' },
  { value: 'az', label: 'A–Z' },
]

type Props = {
  query: string
  onQueryChange: (q: string) => void
  summary: VocabDeckSummary | null
  deck: string
  onDeckChange: (deck: string) => void
  status: VocabStatus | null
  onStatusChange: (status: VocabStatus | null) => void
  sort: VocabSort
  onSortChange: (sort: VocabSort) => void
}

export function VocabFiltersBar(p: Props) {
  const [input, setInput] = useState(p.query)
  const { query, onQueryChange } = p

  // Only an outside change of the query (e.g. "Xem thẻ đã có") resets the box; typing keeps its trailing space.
  useEffect(() => setInput((cur) => (cur.trim() === query ? cur : query)), [query])
  useEffect(() => {
    if (input.trim() === query) return
    const timer = window.setTimeout(() => onQueryChange(input.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [input, query, onQueryChange])

  const deckOptions = [
    { value: DECK_ALL, label: p.summary ? `Tất cả bộ (${p.summary.total.cardCount})` : 'Tất cả bộ' },
    { value: DECK_UNCATEGORIZED, label: p.summary ? `Chưa phân loại (${p.summary.uncategorized.cardCount})` : 'Chưa phân loại' },
    ...(p.summary?.decks ?? []).map((d) => ({ value: d.id, label: `${d.name} (${d.cardCount})` })),
  ]

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_11rem_11rem_12rem]">
      <div className="relative sm:col-span-3 xl:col-span-1">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
        <Input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tìm từ vựng, nghĩa, ví dụ..."
          aria-label="Tìm từ"
          className="bg-card h-10 rounded-xl pl-9 pointer-coarse:h-11"
        />
      </div>
      <VocabFilterSelect icon={Tag} label="Lọc theo bộ từ" value={p.deck} onChange={p.onDeckChange} options={deckOptions} />
      <VocabFilterSelect
        icon={Layers}
        label="Lọc theo trạng thái"
        value={p.status ?? ALL_STATUS}
        onChange={(v) => p.onStatusChange(v === ALL_STATUS ? null : (v as VocabStatus))}
        options={STATUS_OPTIONS}
      />
      <VocabFilterSelect icon={ArrowUpDown} label="Sắp xếp" value={p.sort} onChange={(v) => p.onSortChange(v as VocabSort)} options={SORT_OPTIONS} />
    </div>
  )
}
