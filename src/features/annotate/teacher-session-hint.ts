// supabase-js stores its session under `sb-<project>-auth-token`; presence is only a hint, getSession() confirms it.
export function hasStoredSupabaseSession(storage: Pick<Storage, 'length' | 'key'>): boolean {
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i)
    if (k !== null && /^sb-.+-auth-token$/.test(k)) return true
  }
  return false
}
