import { matchPath } from 'react-router-dom'

export type BreadcrumbSegment =
  | { kind: 'static'; label: string; to?: string }
  | { kind: 'dynamic' }

// Static matchPath table: useMatches() cannot see routes nested in <Routes> under the single * route.
export type BreadcrumbRoute = {
  pattern: string
  crumbs: readonly BreadcrumbSegment[]
}

export type Crumb = { label: string; to?: string }

const DYNAMIC_PLACEHOLDER = '…'

export function resolveBreadcrumbs(
  pathname: string,
  routes: readonly BreadcrumbRoute[],
  dynamicLabel: string | null,
): Crumb[] | null {
  const route = routes.find((r) => matchPath({ path: r.pattern, end: true }, pathname) !== null)
// `crumbs: []` means intentionally no breadcrumb; null means the path is not configured.
  if (!route) return null

  return route.crumbs.map((segment) =>
    segment.kind === 'static'
      ? { label: segment.label, to: segment.to }
      : { label: dynamicLabel ?? DYNAMIC_PLACEHOLDER },
  )
}
