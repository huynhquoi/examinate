/**
 * `/dictation/history` — lịch sử MỌI lượt luyện nghe điền từ của em đang định
 * danh, mọi đề, mọi đoạn — mới nhất trên đầu, phân trang 20/trang (server-side,
 * cùng khuôn `dictation-history/list-action.ts`). Route THẬT (bookmark được) —
 * cùng lý do `/history` (phase-04.md).
 *
 * Route không auth thứ BẢY của app (CLAUDE.md §2 NEVER #8) — nằm TRONG layout
 * route `RequireIdentity` ở `app.tsx`, dùng CHUNG gate với `/dictation`, không
 * thêm bề mặt gác mới.
 */
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, CardContent } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useDictationHistoryList } from '@/features/dictation/use-dictation-history'

function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function fmtDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}p ${String(s).padStart(2, '0')}`
}

export function DictationHistoryPage() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const state = useDictationHistoryList(page)

  return (
    <div className="w-full space-y-4">
      <h1 className="text-xl font-bold">Lịch sử luyện nghe điền từ</h1>

      {state.status === 'loading' && (
        <div className="flex justify-center p-6">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}

      {state.status === 'error' && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
      )}

      {state.status === 'ready' && (
        <>
          {state.attempts.length === 0 ? (
            <Card className="py-4">
              <CardContent className="text-muted-foreground px-4 text-center text-sm">
                Chưa có lượt luyện nghe điền từ nào.
              </CardContent>
            </Card>
          ) : (
            <div className="border-border overflow-hidden rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày</TableHead>
                    <TableHead>Đề</TableHead>
                    <TableHead>Part</TableHead>
                    <TableHead className="text-right">Đúng/Tổng ô</TableHead>
                    <TableHead className="text-right">Thời gian</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.attempts.map((a) => (
                    <TableRow
                      key={a.id}
                      className="hover:bg-accent cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/dictation/history/${a.id}`)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return
                        e.preventDefault()
                        navigate(`/dictation/history/${a.id}`)
                      }}
                    >
                      <TableCell>{fmtDateTime(a.submittedAt)}</TableCell>
                      <TableCell className="whitespace-normal">{a.examTitle}</TableCell>
                      <TableCell className="text-muted-foreground">
                        Part {a.part} · đoạn {a.orderIndex + 1}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {a.correctCount}/{a.blanksTotal}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fmtDuration(a.durationSeconds)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <NumericPagination page={state.page} pageSize={state.pageSize} total={state.total} onPageChange={setPage} />
        </>
      )}
    </div>
  )
}
