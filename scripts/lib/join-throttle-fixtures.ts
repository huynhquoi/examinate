import type { SupabaseClient } from '@supabase/supabase-js'

// Local verify runs share the global failure cap, so scripts that send wrong names start from an empty counter.
export async function clearJoinFailures(admin: SupabaseClient): Promise<void> {
  const { error } = await admin.from('practice_join_failures').delete().gte('created_at', '1970-01-01')
  if (error) throw new Error(`Không xoá được practice_join_failures: ${error.message}`)
}
