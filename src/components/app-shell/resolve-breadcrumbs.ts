import { matchPath } from 'react-router-dom'

export type BreadcrumbSegment =
  | { kind: 'static'; label: string; to?: string }
  | { kind: 'dynamic' }
  // Left out when the screen has not named a parent.
  | { kind: 'parent' }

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
  parent: Crumb | null = null,
): Crumb[] | null {
  const route = routes.find((r) => matchPath({ path: r.pattern, end: true }, pathname) !== null)
// `crumbs: []` means intentionally no breadcrumb; null means the path is not configured.
  if (!route) return null

  return route.crumbs.flatMap((segment): Crumb[] => {
    if (segment.kind === 'static') return [{ label: segment.label, to: segment.to }]
    if (segment.kind === 'parent') return parent ? [parent] : []
    return [{ label: dynamicLabel ?? DYNAMIC_PLACEHOLDER }]
  })
}
