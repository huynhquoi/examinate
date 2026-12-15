const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

// Presigned S3 URLs arrive absolute; a relative path is Supabase-served and needs the API origin.
export const mediaUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${SUPABASE_URL}${path}`)
