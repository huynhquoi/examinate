import type { ReactNode } from 'react'

export function ExamCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container w-full">
      <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2">{children}</div>
    </div>
  )
}
