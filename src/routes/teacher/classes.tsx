import { useState } from 'react'
import { Pencil, Plus, Trash2, UserCog } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ClassNameDialog } from '@/features/teacher/components/class-name-dialog'
import { ClassReassignDialog } from '@/features/teacher/components/class-reassign-dialog'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { useClasses, useDeleteClass, type ClassRow } from '@/features/teacher/use-classes'
import { useIsAdmin, useManageBase } from '@/features/teacher/staff-role'
import { staffName, useStaffUsers } from '@/features/teacher/people/use-people'

export function TeacherClasses() {
  const base = useManageBase()
  const classes = useClasses()
  const remove = useDeleteClass()
  const [dialog, setDialog] = useState<{ target: ClassRow | null } | null>(null)

  const [reassigning, setReassigning] = useState<ClassRow | null>(null)
  const isAdmin = useIsAdmin()
  const staff = useStaffUsers(isAdmin)
  const teacherNames = new Map((staff.data ?? []).map((u) => [u.user_id, staffName(u)]))

  const confirmDelete = (c: ClassRow) => {
    if (window.confirm(`Xoá lớp ${c.name}?`)) remove.mutate(c.id)
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Lớp học"
        actions={
          <Button type="button" onClick={() => setDialog({ target: null })}>
            <Plus />
            Tạo lớp
          </Button>
        }
      />
      <ErrorNote error={remove.error} fallback="Xoá thất bại." />
      <ErrorNote error={classes.error} fallback="Không tải được danh sách lớp." />
      {classes.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {classes.data?.length === 0 && (
        <p className="text-muted-foreground py-10 text-center text-sm">Chưa có lớp nào. Tạo lớp rồi thêm học viên vào.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(classes.data ?? []).map((c) => (
          <Card key={c.id}>
            <CardContent className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link to={`${base}/classes/${c.id}`} className="text-primary block truncate font-semibold hover:underline">
                  {c.name}
                </Link>
                <p className="text-muted-foreground text-sm">{c.studentCount} học viên</p>
                {isAdmin && <p className="text-muted-foreground truncate text-sm">GV: {teacherNames.get(c.teacherId) ?? '…'}</p>}
              </div>
              <div className="flex shrink-0">
                {isAdmin && (
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Chuyển giáo viên lớp ${c.name}`} onClick={() => setReassigning(c)}>
                    <UserCog />
                  </Button>
                )}
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Đổi tên lớp ${c.name}`} onClick={() => setDialog({ target: c })}>
                  <Pencil />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive"
                  aria-label={`Xoá lớp ${c.name}`}
                  disabled={remove.isPending}
                  onClick={() => confirmDelete(c)}
                >
                  <Trash2 />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {reassigning !== null && <ClassReassignDialog target={reassigning} onClose={() => setReassigning(null)} />}
      {dialog !== null && <ClassNameDialog target={dialog.target} onClose={() => setDialog(null)} />}
    </div>
  )
}
