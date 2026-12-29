// Screens whose answers live only in React state: unmounting them loses the work.
export const isDoingAttempt = (pathname: string) =>
  /^\/practice\/[^/]+\/do$/.test(pathname) || /^\/dictation\/(?!history\/)[^/]+\/[^/]+$/.test(pathname)
