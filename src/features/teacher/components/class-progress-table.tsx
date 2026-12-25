import { Link } from 'react-router-dom'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ClassProgressRow } from '../use-classes'
import { StudentActions } from './student-actions'
import { useManageBase } from '../staff-role'

const formatDay = (iso: string | null) => (iso === null ? 'Chưa học' : new Date(iso).toLocaleDateString('vi-VN'))

type Props = { classId: string; rows: ClassProgressRow[] }

export function ClassProgressTable({ classId, rows }: Props) {
  const base = useManageBase()
  return (
    <div className="overflow-x-auto rounded-xl border-[1.5px] border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Họ tên</TableHead>
            <TableHead />
            <TableHead>Học gần nhất</TableHead>
            <TableHead className="text-right">Full test</TableHead>
            <TableHead className="text-right">Điểm cao nhất</TableHead>
            <TableHead className="text-right">Điểm gần nhất</TableHead>
            <TableHead className="text-right">Lượt theo Part</TableHead>
            <TableHead className="text-right">Câu luyện tập</TableHead>
            <TableHead className="text-right">Nghe điền từ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.student_id}>
              <TableCell>
                <Link
                  to={`${base}/students/${r.student_id}`}
                  className="-my-1.5 inline-block py-1.5 text-sm font-medium text-primary hover:underline"
                >
                  {r.full_name}
                </Link>
                <p className="text-xs text-muted-foreground">{r.email ?? 'Chưa có tài khoản'}</p>
              </TableCell>
              <TableCell>
                <StudentActions
                  student={{
                    id: r.student_id,
                    full_name: r.full_name,
                    student_code: r.student_code,
                    email: r.email,
                    class_id: classId,
                  }}
                />
              </TableCell>
              <TableCell className="text-muted-foreground">{formatDay(r.last_activity_at)}</TableCell>
              <TableCell className="text-right tabular-nums">{r.full_tests}</TableCell>
              <TableCell className="text-right tabular-nums">{r.best_total ?? '—'}</TableCell>
              <TableCell className="text-right tabular-nums">{r.latest_total ?? '—'}</TableCell>
              <TableCell className="text-right tabular-nums">{r.part_attempts}</TableCell>
              <TableCell className="text-right tabular-nums">{r.study_answered}</TableCell>
              <TableCell className="text-right tabular-nums">{r.dictation_attempts}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
