export const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

export function mimeForFileName(name: string): string | null {
  const dot = name.lastIndexOf('.')
  return dot < 0 ? null : (MIME_BY_EXT[name.slice(dot).toLowerCase()] ?? null)
}
