import { ExternalLink, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { sourceLink } from '../vocab-format'
import type { VocabCard } from '../vocab-types'

type Props = { card: VocabCard; onEdit: () => void; onDelete: () => void }

export function VocabRowMenu({ card, onEdit, onDelete }: Props) {
  const examLink = sourceLink(card)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Thao tác với thẻ ${card.word}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil />
          Sửa
        </DropdownMenuItem>
        {examLink !== null && (
          <DropdownMenuItem asChild>
            <Link to={examLink}>
              <ExternalLink />
              Mở đề
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
