export const CHANGE_REASONS = [
  { value: 'teacher_busy', label: 'Giáo viên bận' },
  { value: 'holiday', label: 'Nghỉ lễ' },
  { value: 'class_request', label: 'Lớp xin đổi' },
  { value: 'technical', label: 'Lỗi kỹ thuật' },
  { value: 'other', label: 'Khác' },
]

export const NOTE_MAX = 300

export const reasonLabel = (value: string) => CHANGE_REASONS.find((reason) => reason.value === value)?.label ?? value
