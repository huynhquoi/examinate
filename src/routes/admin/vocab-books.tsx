import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { BookImportPanel } from '@/features/teacher/vocab-books/components/book-import-panel'
import { BookRow } from '@/features/teacher/vocab-books/components/book-row'
import { useVocabBooks } from '@/features/teacher/vocab-books/use-vocab-books'

export function AdminVocabBooks() {
  const books = useVocabBooks()

  return (
    <div className="w-full space-y-4">
      <PageHeader title="Sổ từ vựng" meta="Sổ dùng chung cho mọi học viên. Sổ mới nhập hiện ngay với học viên." />

      <BookImportPanel />

      {books.error && (
        <div className="space-y-2">
          <ErrorNote error={books.error} fallback="Không tải được danh sách sổ." />
          <Button type="button" variant="outline" size="sm" onClick={() => void books.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {books.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {books.data?.length === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">Chưa có sổ nào. Chọn file Excel ở trên để nhập.</p>
      )}
      {books.data && books.data.length > 0 && (
        <div className="border-border overflow-x-auto rounded-xl border-[1.5px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tên sổ</TableHead>
                <TableHead>Số từ</TableHead>
                <TableHead>Cập nhật lúc</TableHead>
                <TableHead>Học viên thấy</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {books.data.map((b) => (
                <BookRow key={b.id} book={b} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
