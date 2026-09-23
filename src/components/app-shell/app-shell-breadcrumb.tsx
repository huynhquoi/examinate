/**
 * Render một mảng `Crumb` đã giải ra từ `resolveBreadcrumbs`. Crumb cuối luôn là
 * text (trang hiện tại, `aria-current="page"`); crumb giữa có `to` → Link, không có
 * `to` → text thường (vd "Công cụ" — không có trang liệt kê riêng).
 */
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { Crumb } from './resolve-breadcrumbs'

export function AppShellBreadcrumb({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1
          return (
            <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
              {index > 0 && <span aria-hidden="true">›</span>}
              {crumb.to && !isLast ? (
                <Link to={crumb.to} className="truncate hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span
                  className={cn('truncate', isLast && 'font-medium text-foreground')}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
