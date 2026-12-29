import { PencilLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TablePatch, TableState } from '../../table/table-params'
import { WORD_LEVELS, WORD_PARTS, type BookWordsFilter } from '../vocab-book-words-schema'

type Props = {
  filters: TableState<BookWordsFilter>['filters']
  onChange: (patch: TablePatch<BookWordsFilter>) => void
}

const SELECT_CLASS =
  'border-input bg-background h-9 rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-11 pointer-coarse:text-base'

export function BookWordsFilters({ filters, onChange }: Props) {
  return (
    <>
      <select
        aria-label="Lọc theo Part"
        value={filters.part ?? ''}
        onChange={(e) => onChange({ filters: { part: e.target.value || null } })}
        className={SELECT_CLASS}
      >
        <option value="">Mọi Part</option>
        {WORD_PARTS.map((part) => (
          <option key={part} value={part}>
            Part {part}
          </option>
        ))}
      </select>
      <select
        aria-label="Lọc theo cấp độ"
        value={filters.level ?? ''}
        onChange={(e) => onChange({ filters: { level: e.target.value || null } })}
        className={SELECT_CLASS}
      >
        <option value="">Mọi cấp độ</option>
        {WORD_LEVELS.map((level) => (
          <option key={level}>{level}</option>
        ))}
      </select>
      <Button
        type="button"
        variant={filters.edited === null ? 'outline' : 'secondary'}
        aria-pressed={filters.edited !== null}
        onClick={() => onChange({ filters: { edited: filters.edited === null ? '1' : null } })}
      >
        <PencilLine />
        Đã sửa tay
      </Button>
    </>
  )
}
