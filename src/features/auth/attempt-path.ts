// Screens whose answers live only in React state: unmounting them loses the work.
export const isDoingAttempt = (pathname: string) =>
  /^\/practice\/[^/]+\/do$/.test(pathname) || /^\/dictation\/(?!history\/)[^/]+\/[^/]+$/.test(pathname)

// Also covers Luyện tập, where a teacher's unsaved notes and the open group would be lost with the session.
export const keepsScreenOnSessionLoss = (pathname: string) =>
  isDoingAttempt(pathname) || /^\/practice\/[^/]+\/study$/.test(pathname)
