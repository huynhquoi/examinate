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
