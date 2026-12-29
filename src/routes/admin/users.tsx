import { useEffect, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { FilterChip } from '@/components/filter-chip'
import { NumericPagination } from '@/components/numeric-pagination'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { PasswordOnce } from '@/features/teacher/components/password-once'
import { TeacherCreateDialog } from '@/features/teacher/components/teacher-create-dialog'
import { UserActions, type IssuedPassword } from '@/features/teacher/components/user-actions'
import { USERS_PAGE_SIZE, useUsers, type UserFilter, type UserRow } from '@/features/teacher/use-users'

const FILTERS: { value: UserFilter; label: string }[] = [
  { value: null, label: 'Tất cả' },
  { value: 'teacher', label: 'Giáo viên' },
  { value: 'student', label: 'Học viên' },
  { value: 'admin', label: 'Quản trị' },
  { value: 'orphan', label: 'Thiếu hồ sơ' },
]

const ROLE_LABELS = { admin: 'Quản trị', teacher: 'Giáo viên', student: 'Học viên' } as const

function classOf(user: UserRow): string {
  if (user.role === 'student') return user.class_name ?? 'Chưa xếp lớp'
  return user.class_count > 0 ? `Dạy ${user.class_count} lớp` : '—'
}

export function AdminUsers() {
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<UserFilter>(null)
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [issued, setIssued] = useState<IssuedPassword | null>(null)
  const users = useUsers(query, role, page)

  // The last row of this page is gone, and an empty page carries no total to paginate back with.
  const pastEnd = page > 1 && !users.isPlaceholderData && users.data?.users.length === 0
  useEffect(() => {
    if (pastEnd) setPage(1)
  }, [pastEnd])

  const search = (e: React.FormEvent) => {
    e.preventDefault()
    setQuery(draft.trim())
    setPage(1)
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Người dùng"
        meta="Tài khoản học viên tạo ở trang của từng lớp."
        actions={
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus />
            Tạo giáo viên
          </Button>
        }
      />

      <form onSubmit={search} className="flex max-w-md gap-2">
        <Input aria-label="Tìm theo tên hoặc email" placeholder="Tên hoặc email" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" variant="outline">
          <Search />
          Tìm
        </Button>
      </form>
      <div role="tablist" aria-label="Lọc theo vai trò" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <FilterChip
            key={f.label}
            active={role === f.value}
            onClick={() => {
              setRole(f.value)
              setPage(1)
            }}
          >
            {f.label}
          </FilterChip>
        ))}
      </div>

      <ErrorNote error={users.error} fallback="Không tải được danh sách." />
      {users.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {users.data?.users.length === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">Không có tài khoản nào.</p>
      )}
      {users.data && users.data.users.length > 0 && (
        <div className="border-border overflow-x-auto rounded-xl border-[1.5px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Họ tên</TableHead>
                <TableHead>Vai trò</TableHead>
                <TableHead>Lớp</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.data.users.map((u) => (
                <TableRow key={u.user_id}>
                  <TableCell>
                    <p className="font-medium">{u.full_name ?? '—'}</p>
                    <p className="text-muted-foreground text-xs">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {u.is_orphan ? 'Thiếu hồ sơ' : u.role !== null && ROLE_LABELS[u.role]}
                      {u.is_disabled && <Badge variant="destructive">Đã vô hiệu</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{u.is_orphan ? '—' : classOf(u)}</TableCell>
                  <TableCell className="text-right">
                    <UserActions user={u} onPassword={setIssued} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {users.data && (
        <NumericPagination page={page} pageSize={USERS_PAGE_SIZE} total={users.data.total} onPageChange={setPage} />
      )}

      {issued !== null && (
        <DialogFrame open onOpenChange={() => {}} title="Mật khẩu mới">
          <PasswordOnce {...issued} onDone={() => setIssued(null)} />
        </DialogFrame>
      )}
      {creating && <TeacherCreateDialog onClose={() => setCreating(false)} />}
    </div>
  )
}
