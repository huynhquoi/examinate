/**
 * Hàng tiêu đề trang dùng chung cho khung trang GV/HS: tiêu đề (+ dòng meta) bên TRÁI,
 * nút quay lại (+ hành động) bên PHẢI, cùng một hàng — không xếp trên/dưới (chủ dự án
 * chốt 2026-09-23). Presentational thuần: chỉ `react-router-dom`, an toàn cho bundle HS.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Back = { label: string; to: string } | { label: string; onClick: () => void }

type Props = {
  title: ReactNode
  meta?: ReactNode
  back?: Back
  actions?: ReactNode
}

const BACK_CLASS = 'text-muted-foreground text-sm whitespace-nowrap hover:underline'

export function PageHeader({ title, meta, back, actions }: Props) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div className="min-w-0">
        <h1 className="truncate text-xl font-bold">{title}</h1>
        {meta && <div className="text-muted-foreground mt-0.5 text-xs">{meta}</div>}
      </div>
      {(back || actions) && (
        <div className="flex items-center gap-4">
          {actions}
          {back &&
            ('to' in back ? (
              <Link to={back.to} className={BACK_CLASS}>
                ← {back.label}
              </Link>
            ) : (
              <button type="button" onClick={back.onClick} className={BACK_CLASS}>
                ← {back.label}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
