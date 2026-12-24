import { FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { VocabDeck } from '../vocab-types'

type Props = {
  selected: VocabDeck | null
  onCreate: () => void
  onRename: (deck: VocabDeck) => void
  onDelete: (deck: VocabDeck) => void
}

// Below lg the sidebar is gone: the deck select does the filtering, these buttons manage decks.
export function VocabDeckMobileActions({ selected, onCreate, onRename, onDelete }: Props) {
  return (
    <div className="flex flex-wrap gap-2 lg:hidden">
      <Button type="button" variant="outline" size="sm" onClick={onCreate}>
        <FolderPlus />
        Tạo bộ
      </Button>
      {selected && (
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => onRename(selected)}>
            <Pencil />
            Đổi tên bộ
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onDelete(selected)}>
            <Trash2 />
            Xoá bộ
          </Button>
        </>
      )}
    </div>
  )
}
