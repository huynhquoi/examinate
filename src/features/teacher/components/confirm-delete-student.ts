type Remove = (studentId: string) => Promise<unknown>

export async function confirmDeleteStudent(student: { id: string; full_name: string }, remove: Remove): Promise<boolean> {
  if (!window.confirm(`Xoá ${student.full_name} sẽ xoá tài khoản và toàn bộ lịch sử luyện tập của em này. Xoá?`)) {
    return false
  }
  try {
    await remove(student.id)
    return true
  } catch (err) {
    window.alert(err instanceof Error ? err.message : 'Xoá thất bại.')
    return false
  }
}
