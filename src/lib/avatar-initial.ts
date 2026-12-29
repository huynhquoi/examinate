export function avatarInitial(name: string): string {
  const words = name.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  return last.charAt(0).toUpperCase() || '?'
}
