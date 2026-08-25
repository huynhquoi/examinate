# Deployment

## Frontend

- **Platform:** Vercel (project `huynh-quois-projects/examinate`, account `huynhquoi`)
- **URL:** https://examinate.vercel.app
- **Deploy command:** `vercel --prod --token "$VERCEL_ACCESS_TOKEN"` (token đọc từ `.env`, KHÔNG commit)
- **Build:** `npm run build` (Vite mặc định, mode production) — env vars lấy từ Vercel Dashboard, KHÔNG dùng `--mode remote` khi build trên Vercel
- **Config:** `vercel.json` ở repo root — SPA rewrite (`/(.*) → /index.html`) vì app dùng `react-router` `BrowserRouter`
- **Environment Variables (Production only):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`
  - (Không set `VITE_DEV_SHORTCUTS` — giữ tắt ở production)
- **Git integration:** CHƯA kết nối GitHub (`quoihv-3696/examinate` là private repo, account Vercel khác không tự thấy). Deploy hiện tại đi qua Vercel CLI trực tiếp, không qua git push.
- **Git author requirement (Hobby team):** commit đang deploy phải author bằng email của account Vercel (`hvquoi.cv@gmail.com`), nếu không sẽ bị `BLOCKED` (`TEAM_ACCESS_REQUIRED`). Repo này đã set `git config user.email hvquoi.cv@gmail.com` CỤC BỘ (không phải `--global`) để không ảnh hưởng các repo công ty khác.
- **Preview Deployments:** chưa có cách tắt hẳn qua CLI/API xác nhận được. Vì git chưa kết nối, không có preview tự động từ PR. Nếu sau này kết nối GitHub, cần vào Vercel Dashboard → Project Settings → Git để giới hạn deploy chỉ nhánh `main` trước khi bật.
- **Rollback:** `vercel rollback [deployment-url] --token "$VERCEL_ACCESS_TOKEN"`, hoặc `vercel promote <deployment-id>` trỏ alias về bản cũ.

## Backend (Supabase remote)

- **Project:** `examinate` (ref `qufximgmstophbdysilg`, region ap-southeast-2)
- **Link:** `supabase link --project-ref qufximgmstophbdysilg` (cần `SUPABASE_ACCESS_TOKEN` đúng account trong `.env`)
- **Migrations:** `supabase db push --password "$DB_PASSWORD"` — password lấy từ `SUPABASE_DB_URL` trong `.env.db-remote`
- **Edge Functions:** `supabase functions deploy` — 18 functions (gồm `practice-history`, thêm ở tính năng dashboard luyện tập GV + lịch sử luyện tập học sinh), secrets hệ thống (service_role, anon key, jwks...) tự inject, không cần set tay
- **Auth config:** `supabase config push` — đồng bộ `[auth]` từ `config.toml` (site_url, enable_signup=false, v.v.). CHÚ Ý: lệnh này push CẢ `[storage]` section, có thể fail nếu tier hiện tại không hỗ trợ (ví dụ vector buckets cần paid tier) — không chặn phần auth, chỉ storage phần đó không áp được (không ảnh hưởng vì app không dùng vector/S3 protocol).
- **Seed:** `npx tsx scripts/import-score-conversion.ts seed/score-conversion.csv --remote` — cần `SUPABASE_SERVICE_ROLE_KEY` trong `.env.db-remote`
- **Verify:** `npm run verify:all:remote` — cần `psql` (`brew install libpq`, thêm `$(brew --prefix libpq)/bin` vào PATH)

## Ghi chú

- `.env`, `.env.remote`, `.env.db-remote` đều gitignore — không commit access token/service_role key.
- Sau kỳ thi thật: nhớ `is_published = false` + chặn hết link theo CLAUDE.md §9, KHÔNG tự động qua deploy.
