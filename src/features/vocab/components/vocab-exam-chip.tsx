import { X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

type Props = { title: string | null; onClear: () => void }

export function VocabExamChip({ title, onClear }: Props) {
  return (
    <div className="flex">
      <Badge variant="muted" className="max-w-full gap-1.5 py-1 pr-1 pl-2.5 text-xs font-medium">
        <span className="truncate">{title === null ? 'Từ đề này' : `Từ đề: ${title}`}</span>
        <button
          type="button"
          aria-label="Bỏ lọc theo đề"
          onClick={onClear}
          className="hover:bg-foreground/10 rounded-full p-0.5 pointer-coarse:p-1.5"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      </Badge>
    </div>
  )
}
