/**
 * Nhãn động cho breadcrumb (vd `exam.title`, `student.full_name`) — trang ĐÃ TẢI
 * xong tự gọi `useBreadcrumbLabel(label)`, KHÔNG có request thêm nào ở đây (phase 03,
 * Key Insight #1). Chỉ MỘT ô nhãn vì chỉ một route hoạt động tại một thời điểm.
 *
 * Tự xoá khi trang unmount (route đổi) hoặc khi `label` đổi thành falsy — tránh nhãn
 * cũ của trang trước kẹt lại một nhịp khi mở trang sau (Risk Assessment, phase-03.md).
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

type BreadcrumbLabelContextValue = {
  label: string | null
  setLabel: (label: string | null) => void
}

const BreadcrumbLabelContext = createContext<BreadcrumbLabelContextValue | null>(null)

export function BreadcrumbLabelProvider({ children }: { children: ReactNode }) {
  const [label, setLabel] = useState<string | null>(null)
  const value = useMemo(() => ({ label, setLabel }), [label])

  return (
    <BreadcrumbLabelContext.Provider value={value}>{children}</BreadcrumbLabelContext.Provider>
  )
}

/** Header đọc nhãn hiện tại để render breadcrumb — không set được, chỉ đọc. */
export function useBreadcrumbLabelValue(): string | null {
  return useContext(BreadcrumbLabelContext)?.label ?? null
}

/**
 * Trang gọi hook này khi đã có nhãn động (vd sau khi tải xong `exam.title`).
 * `label` falsy (`null`/`undefined`) → không set gì, breadcrumb hiện "…" (chờ tải).
 */
export function useBreadcrumbLabel(label: string | null | undefined): void {
  const setLabel = useContext(BreadcrumbLabelContext)?.setLabel

  useEffect(() => {
    if (!setLabel) return
    setLabel(label ?? null)
    return () => setLabel(null)
  }, [setLabel, label])
}
