import { presignGet } from './media-storage.ts'

// 3h covers a 120-minute full test plus late starts and slow networks (CLAUDE.md §6).
const SIGNED_URL_TTL_SECONDS = 3 * 60 * 60

// Sign everything in one pass and keep the URLs; re-signing per render busts the browser cache.
export function signMediaPaths(bucketPaths: string[]): Promise<Map<string, string>> {
  return presignGet(bucketPaths, SIGNED_URL_TTL_SECONDS)
}
