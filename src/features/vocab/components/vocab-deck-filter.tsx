import { FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { FilterChip } from '@/components/filter-chip'
import { Button } from '@/components/ui/button'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabDeck, type VocabDeckFilter, type VocabDeckSummary } from '../vocab-types'

type Props = {
  summary: VocabDeckSummary
  value: VocabDeckFilter
  onChange: (deck: VocabDeckFilter) => void
  onCreate: () => void
  onRename: (deck: VocabDeck) => void
  onDelete: (deck: VocabDeck) => void
}

export function VocabDeckFilter({ summary, value, onChange, onCreate, onRename, onDelete }: Props) {
  const selected = summary.decks.find((d) => d.id === value) ?? null

  return (
    <div className="space-y-2">
      <div role="tablist" aria-label="Chọn bộ từ" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <FilterChip active={value === DECK_ALL} onClick={() => onChange(DECK_ALL)}>
          Tất cả ({summary.total.cardCount})
        </FilterChip>
        {summary.decks.map((d) => (
          <FilterChip key={d.id} active={value === d.id} onClick={() => onChange(d.id)}>
            {d.name} ({d.cardCount})
          </FilterChip>
        ))}
        <FilterChip active={value === DECK_UNCATEGORIZED} onClick={() => onChange(DECK_UNCATEGORIZED)}>
          Chưa phân loại ({summary.uncategorized.cardCount})
        </FilterChip>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCreate}>
          <FolderPlus />
          Tạo bộ
        </Button>
        {selected && (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => onRename(selected)}>
              <Pencil />
              Đổi tên
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onDelete(selected)}>
              <Trash2 />
              Xoá bộ
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
