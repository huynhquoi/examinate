import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useBreadcrumbLabelValue, useBreadcrumbParentValue } from './breadcrumb-label-context'
import { resolveBreadcrumbs, type BreadcrumbRoute } from './resolve-breadcrumbs'

export function AppShellBreadcrumb({ routes }: { routes: readonly BreadcrumbRoute[] }) {
  const location = useLocation()
  const dynamicLabel = useBreadcrumbLabelValue()
  const crumbs = resolveBreadcrumbs(location.pathname, routes, dynamicLabel, useBreadcrumbParentValue())
  // A single crumb only repeats the active sidebar item and the page title.
  if (!crumbs || crumbs.length < 2) return null

  return (
    <nav aria-label="Breadcrumb" className="min-h-7 w-full min-w-0 shrink-0 pb-1 print:hidden">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1
          return (
            <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
              {index > 0 && <span aria-hidden="true">›</span>}
              {crumb.to && !isLast ? (
                <Link to={crumb.to} className="-my-3 truncate py-3 hover:underline">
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
