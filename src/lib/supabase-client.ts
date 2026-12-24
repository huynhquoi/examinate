import { createClient } from '@supabase/supabase-js'
import { assertClientSafeKey } from './assert-client-safe-key'

const url = import.meta.env.VITE_SUPABASE_URL

const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    'Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY. Xem .env.example.',
  )
}

assertClientSafeKey(key)

export const supabase = createClient(url, key, {
  // PKCE: a crafted #access_token link must not switch this browser to someone else's account.
  auth: { flowType: 'pkce' },
})
