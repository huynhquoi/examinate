import { useRef } from 'react'
import { Download, FileSpreadsheet } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { duplicateNameKeys, importableItems } from '../book-import-queue'
import { useVocabBookImport } from '../use-vocab-book-import'
import { BookImportCard } from './book-import-card'

const TEMPLATE_URL = '/vocab-book-template.xlsx'

export function BookImportPanel() {
  const queue = useVocabBookImport()
  const { dialogProps: leave } = useLeaveAttemptGuard(queue.importing)
  const input = useRef<HTMLInputElement>(null)
  const duplicates = duplicateNameKeys(queue.items)
  const count = importableItems(queue.items).length
  const checking = queue.items.filter((i) => i.state.status === 'checking').length

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    queue.add([...(e.target.files ?? [])])
    // Picking the same file again after editing it must fire change again.
    e.target.value = ''
  }

  return (
    <section aria-label="Nhập từ Excel" className="border-border space-y-3 rounded-xl border-[1.5px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Nhập từ Excel</h2>
          <p className="text-muted-foreground text-sm">
            Mỗi file là một sổ, chọn được nhiều file cùng lúc. Trùng tên sổ đang có thì cập nhật sổ đó, học viên giữ tiến độ.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={TEMPLATE_URL}
            download
            className="border-border hover:bg-accent inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium pointer-coarse:min-h-11"
          >
            <Download className="size-4" />
            File mẫu
          </a>
          <Button type="button" variant="outline" disabled={queue.importing} onClick={() => input.current?.click()}>
            <FileSpreadsheet />
            Chọn file
          </Button>
          <input ref={input} type="file" accept=".xlsx" multiple hidden aria-label="Chọn file sổ từ vựng" onChange={pick} />
        </div>
      </div>

      {queue.items.length > 0 && (
        <>
          <ul className="space-y-3">
            {queue.items.map((item) => (
              <BookImportCard
                key={item.key}
                item={item}
                duplicate={duplicates.has(item.key)}
                locked={queue.importing}
                onRecheck={(name) => queue.recheck(item, name)}
                onConfirmRemoval={(value) => queue.confirmRemoval(item.key, value)}
                onRemove={() => queue.remove(item.key)}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={count === 0 || checking > 0 || queue.importing}
              onClick={() => void queue.importAll()}
            >
              {queue.importing ? 'Đang nhập…' : `Nhập ${count} sổ`}
            </Button>
            {checking > 0 && <p className="text-muted-foreground text-sm">Đang kiểm tra {checking} file…</p>}
          </div>
        </>
      )}
      <DialogFrame open={leave.open} onOpenChange={(open) => !open && leave.onStay()} title="Rời trang khi đang nhập?">
        <p className="text-sm">Các sổ còn lại vẫn được nhập tiếp, nhưng bạn sẽ không thấy sổ nào bị lỗi.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={leave.onLeave}>
            Rời trang
          </Button>
          <Button type="button" onClick={leave.onStay}>
            Ở lại
          </Button>
        </div>
      </DialogFrame>
    </section>
  )
}
