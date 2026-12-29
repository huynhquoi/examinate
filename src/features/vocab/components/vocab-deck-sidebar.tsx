import { Folder, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { BookShortcutRows } from '@/features/vocab-books/components/book-shortcuts'
import type { VocabBook } from '@/features/vocab-books/vocab-books-types'
import { cn } from '@/lib/utils'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabDeck, type VocabDeckSummary } from '../vocab-types'

type Props = {
  summary: VocabDeckSummary
  books: VocabBook[]
  value: string
  onChange: (deck: string) => void
  onCreate: () => void
  onRename: (deck: VocabDeck) => void
  onDelete: (deck: VocabDeck) => void
}

const GROUP = 'text-muted-foreground px-3 pt-3 pb-1 text-xs font-bold'
const ROW = 'flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors pointer-coarse:min-h-11'

function Row({ active, label, count, onClick }: { active: boolean; label: string; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      onClick={onClick}
      className={cn(ROW, 'flex-1', active ? 'bg-primary-soft text-primary-soft-foreground font-bold' : 'hover:bg-accent font-medium')}
    >
      <Folder className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-muted-foreground tabular-nums">{count}</span>
    </button>
  )
}

export function VocabDeckSidebar({ summary, books, value, onChange, onCreate, onRename, onDelete }: Props) {
  return (
    <nav aria-label="Bộ từ vựng" className="border-border bg-card space-y-1 rounded-2xl border p-3 shadow-sm">
      <div className="flex items-center justify-between px-1 pb-1">
        <h2 className="text-base font-bold">Bộ từ vựng</h2>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onCreate} aria-label="Tạo bộ từ mới">
          <Plus />
        </Button>
      </div>
      <Row active={value === DECK_ALL} label="Tất cả" count={summary.total.cardCount} onClick={() => onChange(DECK_ALL)} />
      <Row
        active={value === DECK_UNCATEGORIZED}
        label="Chưa phân loại"
        count={summary.uncategorized.cardCount}
        onClick={() => onChange(DECK_UNCATEGORIZED)}
      />
      {books.length > 0 && (
        <>
          <h3 className={GROUP}>Sổ có sẵn</h3>
          <BookShortcutRows books={books} />
          {summary.decks.length > 0 && <h3 className={GROUP}>Bộ của bạn</h3>}
        </>
      )}
      {summary.decks.map((d) => (
        <div key={d.id} className="flex items-center gap-1">
          <Row active={value === d.id} label={d.name} count={d.cardCount} onClick={() => onChange(d.id)} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Thao tác với bộ ${d.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onRename(d)}>
                <Pencil />
                Đổi tên
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => onDelete(d)}>
                <Trash2 />
                Xoá bộ
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ))}
    </nav>
  )
}
