import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { ClassesTable } from '@/features/teacher/classes/classes-table'
import { ClassNameDialog } from '@/features/teacher/components/class-name-dialog'
import { ClassReassignDialog } from '@/features/teacher/components/class-reassign-dialog'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { useDeleteClass, type ClassRow } from '@/features/teacher/use-classes'

export function TeacherClasses() {
  const remove = useDeleteClass()
  const [naming, setNaming] = useState<{ target: ClassRow | null } | null>(null)
  const [reassigning, setReassigning] = useState<ClassRow | null>(null)

  const confirmDelete = (c: ClassRow) => {
    if (window.confirm(`Xoá lớp ${c.name}?`)) remove.mutate(c.id)
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Lớp học"
        actions={
          <Button type="button" onClick={() => setNaming({ target: null })}>
            <Plus />
            Tạo lớp
          </Button>
        }
      />
      <ErrorNote error={remove.error} fallback="Xoá thất bại." />
      <ClassesTable
        busy={remove.isPending}
        onRename={(target) => setNaming({ target })}
        onReassign={setReassigning}
        onDelete={confirmDelete}
      />
      {reassigning !== null && <ClassReassignDialog target={reassigning} onClose={() => setReassigning(null)} />}
      {naming !== null && <ClassNameDialog target={naming.target} onClose={() => setNaming(null)} />}
    </div>
  )
}
