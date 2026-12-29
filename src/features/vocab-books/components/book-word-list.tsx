import { Folder } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { VocabWordCell } from '@/features/vocab/components/vocab-word-cell'
import type { BookWord, BookWordStatus } from '../vocab-books-types'

const STATUS: Record<BookWordStatus, { label: string; variant: 'default' | 'success' | 'muted' }> = {
  due: { label: 'Đến hạn ôn', variant: 'default' },
  learned: { label: 'Đã học', variant: 'success' },
  new: { label: 'Chưa học', variant: 'muted' },
}

type Props = {
  words: BookWord[]
  selected: ReadonlySet<string>
  deckNameOf: (deckId: string) => string | null
  onToggle: (id: string) => void
}

export function BookWordList({ words, selected, deckNameOf, onToggle }: Props) {
  return (
    <ul className="divide-border divide-y">
      {words.map((w) => {
        const deckName = w.deckId === null ? null : deckNameOf(w.deckId)
        const facts = [w.pos, w.level, w.ipaUs].filter(Boolean).join(' · ')
        const origin = [
          w.part === null ? null : `Part ${w.part}`,
          w.testsCount === null ? null : `${w.testsCount} đề`,
        ].filter(Boolean)
        return (
          <li key={w.id} className="flex items-start gap-2 p-3 sm:gap-3 sm:px-4">
            <label className="grid size-8 shrink-0 cursor-pointer place-items-center pointer-coarse:size-10">
              <input
                type="checkbox"
                checked={selected.has(w.id)}
                onChange={() => onToggle(w.id)}
                aria-label={`Chọn “${w.word}”`}
                className="accent-primary size-4"
              />
            </label>
            <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] sm:items-center">
              <div className="min-w-0">
                <VocabWordCell word={w.word} />
                {facts !== '' && <p className="text-muted-foreground text-xs break-words">{facts}</p>}
              </div>
              <p className="min-w-0 text-sm break-words">{w.meaning}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:w-40 sm:flex-col sm:items-end">
                <Badge variant={STATUS[w.status].variant}>{STATUS[w.status].label}</Badge>
                {origin.length > 0 && <span className="text-muted-foreground">{origin.join(' · ')}</span>}
                {deckName !== null && (
                  <span className="text-muted-foreground flex max-w-full items-center gap-1">
                    <Folder className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{deckName}</span>
                  </span>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
