const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

export const mediaUrl = (relativePath: string) => `${SUPABASE_URL}${relativePath}`
