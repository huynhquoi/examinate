/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  /** Định dạng mới `sb_publishable_*`. Ưu tiên dùng biến này. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Legacy anon JWT. Supabase deprecate cuối 2026 — giữ để không vỡ khi chuyển tiếp. */
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
