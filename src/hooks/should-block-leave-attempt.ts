/**
 * Predicate THUẦN của `useLeaveAttemptGuard` (`use-leave-attempt-guard.ts`) — tách file
 * riêng để `scripts/verify-leave-attempt-guard.ts` import được mà không kéo theo
 * `window`/React (tsconfig của scripts không có lib DOM — cùng lý do
 * `resolve-breadcrumbs.ts`). Không import alias `@/`.
 */
type LocationLike = { pathname: string; search: string }

export function shouldBlockLeave(input: {
  enabled: boolean
  allowed: boolean
  currentLocation: LocationLike
  nextLocation: LocationLike
}): boolean {
  const { enabled, allowed, currentLocation, nextLocation } = input
  return (
    enabled &&
    !allowed &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search)
  )
}
