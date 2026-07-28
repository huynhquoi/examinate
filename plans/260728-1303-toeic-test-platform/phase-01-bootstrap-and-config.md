# Phase 01 — Bootstrap & cấu hình bảo mật

## Context Links
- [plan.md](plan.md)
- [CLAUDE.md §9 — Cấu hình bắt buộc](../../CLAUDE.md)
- [Biên bản brainstorm §7](../reports/brainstorm-260728-1048-toeic-platform-design.md)

## Overview
- **Priority:** Chặn mọi thứ khác
- **Status:** 🟡 phần local XONG (2026-07-28) — phần cần tài khoản ngoài: HOÃN theo yêu cầu user
- **Effort:** S
- Dựng repo, Vite app, project Supabase, và **toàn bộ hàng rào bảo mật trước commit đầu tiên**.

## Trạng thái thực tế

**Xong và đã verify:**

| Việc | Bằng chứng |
|------|-----------|
| `.gitignore` | Viết trước `git init` (git chưa init → rủi ro commit = 0) |
| Vite + React 18 + TS | `npm run build` ✓ 412ms · dev server HTTP 200 · TSX transform 200 |
| Tailwind v4 + shadcn config | `@tailwindcss/vite`, `components.json` (style new-york, cssVariables) |
| Montserrat self-host | Chỉ subset `latin` + `vietnamese` → 16 file font (thay vì 40) |
| `supabase-client.ts` anon-only | Có guard runtime chặn `service_role` JWT / `sb_secret_*` |
| gitleaks config | **Đã test bằng 4 secret giả — 4/4 case đúng** |
| Quét toàn project | 34 file, 0 finding |
| `robots.txt` + `noindex` | Phục vụ đúng qua dev server |
| `supabase init` | `supabase/config.toml` sinh xong |
| typecheck + lint | Cả hai sạch |

**Git (xong 2026-07-28):**

| Việc | Bằng chứng |
|------|-----------|
| Repo | [quoihv-3696/examinate](https://github.com/quoihv-3696/examinate) — `visibility: PRIVATE` (đã query API xác nhận) |
| Chủ repo | Cá nhân, KHÔNG đặt dưới org công ty — giữ đúng lập luận "hệ thống đóng" ở §12 |
| Commit đầu | `cf17953`, branch `main`, 33 file |
| Remote sạch | API tree: 33 blob, `grep` file cấm → 0 |
| Local ↔ remote | Cùng SHA, đồng bộ |
| Hook | `core.hooksPath = .githooks`, đã bật TRƯỚC commit đầu |
| Hook chặn được | Thử commit service_role JWT thật → **bị từ chối**, commit count giữ nguyên 1, secret redact trong log |

**Hoãn (cần tài khoản ngoài):**

- Project Supabase remote (`supabase link`), bucket `exam-media` private, tắt đăng ký tự do
- Vercel deploy + tắt preview deployment

## Rủi ro đã ghi nhận (accepted)

**react-router 7.18.1 — GHSA-qwww-vcr4-c8h2 (high, RSC Mode CSRF Bypass).**
Không có bản patch: 7.18.1 là latest và mọi bản ≥ 7.12.0 đều trong dải bị ảnh hưởng. Đường ra duy nhất là pin lùi về 7.11.0.

Quyết định: **giữ 7.18.1**. Lỗ hổng chỉ tồn tại ở RSC mode; dự án dùng `BrowserRouter` SPA thuần, không RSC, không server action → đường code đó không chạm tới được. Pin lùi đổi một rủi ro không chạm tới lấy một rủi ro thật (đóng băng dep, không nhận patch về sau). Rà lại khi upstream ra bản vá.

**brace-expansion DoS (high) qua `minimatch` của eslint.** Dev-only. Vector là glob pattern độc hại mà ta tự viết. Fix cần eslint@10 (breaking). Không đáng.

## Key Insights

Phase này không có trong CLAUDE.md §10, nhưng phải chạy trước. Lý do: các cấu hình ở §9 mất hiệu lực nếu làm sau.

- Đổi repo public → private **không xoá được** history đã bị clone/index.
- Thêm `.gitignore` sau khi đã commit file đề = file vẫn nằm trong history.
- Rò `service_role` key = bypass toàn bộ RLS, đọc thẳng bảng `questions`. Đây là điểm sụp đổ duy nhất của cả mô hình bảo mật (CLAUDE.md NEVER #7).

## Requirements

**Functional**
- Vite + React 18 + TypeScript chạy được, Tailwind + shadcn/ui cài xong
- Font Montserrat
- Kết nối được Supabase project bằng anon key
- Supabase CLI link local ↔ remote, migration chạy được

**Non-functional**
- Repo private
- Không có secret nào trong git history
- Preview deploy tắt

## Related Code Files

**Tạo mới**
- `.gitignore`
- `.env.example` (chỉ tên biến, không giá trị)
- `package.json`, `vite.config.ts`, `tsconfig.json`
- `tailwind.config.js`, `components.json` (shadcn)
- `src/lib/supabase-client.ts` — chỉ anon key
- `supabase/config.toml`
- `.githooks/pre-commit` hoặc `.pre-commit-config.yaml`

## Implementation Steps

1. **`.gitignore` TRƯỚC `git init`.** Nội dung tối thiểu:
   ```
   node_modules/
   dist/
   .env
   .env.*
   !.env.example
   *.xlsx
   *.xls
   /exam-source/
   /seed/
   /media/
   *.mp3
   *.wav
   .DS_Store
   ```
2. `git init`, commit đầu tiên chỉ chứa `.gitignore`. Verify `git status` không thấy file nào bất ngờ.
3. Tạo repo GitHub **private**: `gh repo create examinate --private --source=. --remote=origin`
4. Cài gitleaks pre-commit hook. Verify: thử commit một file chứa chuỗi giống service key → hook phải chặn.
5. Scaffold Vite: `npm create vite@latest . -- --template react-ts`
6. Tailwind + shadcn/ui init. Thêm Montserrat vào `index.html` + `tailwind.config.js`.
7. Tạo Supabase project (region gần VN nhất). Ghi lại project ref.
8. `supabase init` + `supabase link --project-ref <ref>`.
9. `src/lib/supabase-client.ts` — chỉ `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`. **Không bao giờ có service_role ở đây.**
10. Tạo Storage bucket `exam-media`, đặt **private**.
11. Supabase Auth: tắt "Enable email signups". Tạo tay 1 tài khoản GV.
12. Deploy Vercel, import repo private. Vào Settings → Git → **tắt hẳn Preview Deployments**.
13. Thêm `public/robots.txt` với `User-agent: * / Disallow: /` và thẻ `noindex`.

## Todo List

- [x] `.gitignore` viết xong trước `git init`
- [x] Repo GitHub **private**: [quoihv-3696/examinate](https://github.com/quoihv-3696/examinate) — commit đầu `cf17953`, 33 file, remote xác nhận 0 file cấm
- [x] gitleaks config test bằng secret giả (4/4 case đúng) + hook ở `.githooks/pre-commit`
- [x] Bật hook: `core.hooksPath = .githooks` — **đã kiểm hook CHẶN được service_role JWT thật** (commit bị từ chối, số commit giữ nguyên 1)
- [x] Vite + React 18 + TS chạy `npm run dev`
- [x] Tailwind v4 + shadcn config + Montserrat (latin + vietnamese)
- [x] `supabase init` local
- [ ] Supabase project remote, `supabase link` — **HOÃN (user)**
- [x] `supabase-client.ts` chỉ dùng anon key + guard runtime
- [ ] Bucket `exam-media` private — **HOÃN (cần remote project)**
- [ ] Auth tắt đăng ký tự do, có 1 tài khoản GV — **HOÃN (cần remote project)**
- [ ] Vercel deploy, preview deploy TẮT HẲN — **HOÃN (user)**
- [x] `robots.txt` + `noindex`

## Success Criteria

- `git log -p | grep -iE 'service_role|eyJ|SUPABASE_SERVICE'` → không ra gì
- `gh repo view --json visibility` → `PRIVATE`
- Truy cập URL của một file trong bucket không có signed URL → 403
- Vercel dashboard: không có preview deployment nào được phép sinh
- `npm run build` pass

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| Commit nhầm `.env` ở bước scaffold | `.gitignore` viết trước `git init` — bước 1, không phải bước 5 |
| Vite template sinh sẵn file có secret placeholder | Đọc `git status` thủ công trước commit đầu |
| Quên tắt preview deploy, PR sau này sinh URL public | Đưa vào checklist, verify ở Vercel dashboard chứ không tin trí nhớ |

## Security Considerations

- `service_role` key: chỉ đặt trong Supabase Dashboard → Edge Functions → Secrets. Không vào `.env` local, không vào Vercel env vars.
- `.env.example` chỉ liệt kê tên biến.
- Nếu lỡ commit secret: rotate key ngay ở Supabase dashboard, đừng chỉ xoá file.

## Next Steps
→ [Phase 02 — Schema + RLS + seed](phase-02-schema-rls-seed.md)
