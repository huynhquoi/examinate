/**
 * Danh sách đề đã import.
 *
 * Có nút "Nhập đề" dẫn sang trang đọc file Excel — KHÔNG phải form gõ 200 câu. Excel
 * vẫn là công cụ soạn đề (§5); trang kia làm ba việc Excel không làm được: đối chiếu với
 * hằng số TOEIC, báo lỗi kèm số dòng, và đưa media lên bucket.
 *
 * `npm run import:exam` vẫn dùng được và vẫn là đường đi cho remote.
 *
 * Tìm tên + lọc tag chạy TRÊN MÁY, trên dữ liệu `useExams()` đã tải (một GV, vài chục
 * đề) — không gọi server thêm. State lọc tạm, rời trang là mất (không query string).
 */
import { useMemo, useState } from 'react'
import { Inbox, Plus, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EXAM_TABLE_COLUMNS, ExamRow } from '@/features/teacher/components/exam-row'
import { ExamListToolbar } from '@/features/teacher/components/exam-list-toolbar'
import type { Tag } from '@/features/teacher/use-exam-tags'
import { useExams } from '@/features/teacher/use-exams'

export function TeacherExams() {
  const exams = useExams()
  const [query, setQuery] = useState('')
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])

  // Chỉ tag đang gắn trên ít nhất một đề — chọn tag không đề nào có thì luôn ra rỗng.
  const availableTags = useMemo(() => {
    const byId = new Map<string, Tag>()
    for (const exam of exams.data ?? []) for (const tag of exam.tags) byId.set(tag.id, tag)
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [exams.data])

  // Tag đã chọn mà vừa bị gỡ khỏi mọi đề thì bỏ khỏi bộ lọc — nếu không, nó biến khỏi
  // menu nhưng vẫn lọc, GV kẹt ở danh sách rỗng mà không có ô nào để bỏ tích.
  const activeTagIds = selectedTagIds.filter((id) => availableTags.some((t) => t.id === id))

  const needle = query.trim().toLowerCase()
  const filtered = (exams.data ?? []).filter(
    (exam) =>
      (needle.length === 0 || exam.title.toLowerCase().includes(needle)) &&
      activeTagIds.every((id) => exam.tags.some((t) => t.id === id)),
  )

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">Đề thi</h1>
        <Button asChild size="sm">
          <Link to="/teacher/exams/new">
            <Plus />
            Nhập đề
          </Link>
        </Button>
      </div>

      {exams.isPending && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      {exams.isError && (
        <p className="flex items-center gap-1.5 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          <TriangleAlert className="size-4" />
          Không tải được danh sách đề. Tải lại trang.
        </p>
      )}

      {exams.data && exams.data.length === 0 && (
        <Card>
          <CardContent className="space-y-2 text-center">
            <Inbox className="mx-auto size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Chưa có đề nào</p>
            <p className="text-sm text-muted-foreground">
              Bấm <strong>Nhập đề</strong> ở trên: tải file mẫu, điền, rồi tải lên.
              <br />
              Hoặc bằng dòng lệnh:{' '}
              <code className="mt-1 inline-block">
                npm run import:exam -- de.xlsx --media &lt;dir&gt; --title "..."
              </code>
            </p>
          </CardContent>
        </Card>
      )}

      {exams.data && exams.data.length > 0 && (
        <div className="space-y-3">
          <ExamListToolbar
            query={query}
            onQueryChange={setQuery}
            tags={availableTags}
            selectedTagIds={activeTagIds}
            onSelectedTagIdsChange={setSelectedTagIds}
          />
          <div className="overflow-hidden rounded-xl border-[1.5px] border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tên</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Ngày tạo</TableHead>
                  <TableHead>Tag</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((exam) => (
                  <ExamRow key={exam.id} exam={exam} />
                ))}
                {filtered.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={EXAM_TABLE_COLUMNS} className="py-6 text-center text-muted-foreground">
                      Không có đề nào khớp bộ lọc.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
