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

## Config-as-code thay vì bấm dashboard

Plan gốc viết "vào dashboard tắt đăng ký tự do" và "tạo bucket private" — tức click tay. Cách đó không có trong version control, không review được, và sau 3 tháng không ai biết đã bấm gì. Cả hai khai được trong `supabase/config.toml`:

| Việc | Khai ở đâu | Verify (local stack) |
|------|-----------|---------------------|
| Bucket `exam-media` private | `[storage.buckets.exam-media] public = false` + `allowed_mime_types` | API trả `public: false` ✓ |
| Tắt đăng ký tự do | `[auth] enable_signup = false` **và** `[auth.email] enable_signup = false` | `POST /auth/v1/signup` → `422 signup_disabled` ✓ |
| Chặn anonymous sign-in | `[auth] enable_anonymous_sign_ins = false` | (mặc định đã false) |
| Redirect URL | `site_url` + `additional_redirect_urls` → port 5173 của Vite | — |

> **SỬA (2026-07-28):** dòng dưới đây trước ghi *"tắt cả hai tầng `enable_signup`"* — **sai**. `[auth.email] enable_signup` map tới `GOTRUE_EXTERNAL_EMAIL_ENABLED`, tức tắt hẳn email provider → GV không đăng nhập được. Chi tiết ở [phase 02](phase-02-schema-rls-seed.md) → "Ba phát hiện thật khi verify". Cờ đúng để chặn signup chỉ là `[auth] enable_signup`.

### Đẩy lên remote: `config push`, KHÔNG phải `db push`

> **SỬA (2026-07-28):** bản đầu của mục này ghi *"`supabase link` + `supabase db push` tái lập đúng những thứ này"* — **sai tên lệnh**. `db push` CHỈ đẩy migration trong `supabase/migrations/`. Nó không chạm tới cấu hình auth hay storage.

Đúng là ba lệnh, ba việc khác nhau:

| Lệnh | Đẩy cái gì |
|------|-----------|
| `supabase db push` | Migration SQL (schema, RLS, GRANT, function) |
| `supabase config push` | `config.toml` → cấu hình auth/API của project remote |
| *(không có lệnh)* | `supabase/seed.sql` — cố ý, seed chỉ dành cho local |

**Đã kiểm trên project thật:** trước khi `config push`, remote có `disable_signup: false` trong lúc local có `true`. Tức **config.toml không tự áp lên remote** — nếu chỉ `db push` rồi tưởng xong thì đăng ký tự do vẫn mở trên môi trường thi thật.

Đọc trạng thái remote bất kỳ lúc nào bằng `npm run verify:lockdown:remote` — nó gọi `/auth/v1/settings` (endpoint không cần auth) nên xác định được, không phải đoán.

`[storage.buckets.*]` có được `config push` đẩy lên hay không thì **chưa xác nhận** — tài liệu CLI mô tả mục đó cho local. Kiểm bằng `verify:lockdown:remote` sau khi push, và nếu không thì tạo bucket tay trong Dashboard (vẫn phải `public = false`).

## Port riêng cho project này

Máy dev đang chạy project Supabase khác (`meeting-translation`) giữ dải mặc định 54321–54324. Đã chuyển `examinate` sang **553xx** (giữ nguyên offset): api 55321 · db 55322 · studio 55323 · smtp 55324 · shadow 55320 · pooler 55329 · analytics 55327.

## Verify bảo mật Storage (local stack)

| Phép thử | Kết quả |
|----------|---------|
| anon liệt kê bucket | HTTP 200 nhưng body `[]` — RLS lọc sạch, không rò tên bucket |
| anon tải file trực tiếp | chặn (400/404) |
| Không auth gì cả | chặn (400) |
| Signed URL TTL 10800s, không kèm apikey | **200, trả đúng nội dung** ✓ |
| Signature đổi 1 ký tự ở giữa | chặn 400 |
| Payload bị sửa (đổi `url` trong token) | chặn 400 |
| Token hợp lệ + path object khác | chặn 400 |
| Token hết hạn | chặn 400 `"exp" claim timestamp check failed` |

**Ghi chú về phép thử sai:** lần đầu tôi đổi ký tự **cuối** của signature và nhận 200, tưởng là lỗ hổng. Không phải: signature HS256 dài 43 ký tự base64url = 258 bit cho 256 bit dữ liệu, nên 2 bit cuối không dùng và nhiều ký tự cuối khác nhau decode ra **cùng một signature**. Phải sửa ký tự ở giữa mới là phép thử đúng.

## Guard anon key — đã tách module và test

`assertAnonKey` chuyển từ trong `supabase-client.ts` ra `src/lib/assert-anon-key.ts` (hàm thuần). Lý do: guard nằm trong client thì chỉ chạy lúc module load trong browser, `npm run build` không kích hoạt được → không test được.

`npm run verify:anon-key` — **6/6 case đúng**, dùng key THẬT của local stack:

| Case | Kỳ vọng | Kết quả |
|------|---------|---------|
| anon JWT thật | cho qua | ✓ |
| service_role JWT thật | CHẶN | ✓ |
| `sb_publishable_*` | cho qua | ✓ |
| `sb_secret_*` | CHẶN | ✓ |
| chuỗi rác không phải JWT | cho qua | ✓ |
| JWT payload không decode được | cho qua | ✓ |

Test cả chiều "không chặn oan" — một guard chặn hết mọi thứ thì vô dụng ngang guard không chặn gì.

## Deploy Edge Function KHÔNG cần `supabase login`

> **SỬA (2026-07-29):** phase-04 ban đầu ghi deploy "cần `supabase login`" — **chưa đầy đủ**.

`functions deploy` chỉ cần một **Personal Access Token**, lấy từ chính dashboard đang mở trong browser:

```
Dashboard → Account Settings → Access Tokens → Generate new token

SUPABASE_ACCESS_TOKEN=sbp_... \
  npx supabase functions deploy start-attempt --project-ref qufximgmstophbdysilg
```

Không cần OAuth trên máy đang làm việc. Hữu ích khi account Supabase nằm ở email khác không đăng nhập được ở máy này.

**MỨC ĐỘ RỦI RO — PAT là credential quyền cao nhất của dự án.** Nó quản được MỌI project và MỌI org của chủ tài khoản, không giới hạn ở `examinate`. Lớn hơn `service_role` (một project) và mật khẩu DB (một database). Supabase không cho scope PAT theo project.

Giảm thiểu: **thu hồi ngay sau khi deploy**. Và deploy MỘT LẦN ở cuối thay vì mỗi phase — phase 05–09 còn thêm 3–4 function, deploy từng phase là phơi PAT nhiều lần thay vì một lần.

`.gitleaks.toml` có luật `supabase-personal-access-token` (`sbp_` + 40 hex) — config trước 2026-07-29 KHÔNG bắt được định dạng này.

## Hoãn (cần OAuth qua browser)

- Project Supabase remote: `supabase login` + `supabase link` + `supabase db push`
- Vercel deploy + tắt hẳn preview deployment
- Tạo 1 tài khoản GV (qua admin API sau khi link, vì `enable_signup = false`)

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
- [x] `supabase init` + local stack chạy được (port 553xx, không đụng project khác)
- [x] Bucket `exam-media` **private** — khai bằng config-as-code, verify qua API
- [x] Auth **tắt đăng ký tự do** — verify: signup trả `422 signup_disabled`
- [x] Signed URL hoạt động + chống giả mạo (4 phép thử tamper đều bị chặn)
- [x] `supabase-client.ts` chỉ dùng anon key; guard tách module, **6/6 case test đúng**
- [x] `.env` local có, đã xác nhận bị `.gitignore` chặn
- [x] `robots.txt` + `noindex`
- [ ] `supabase link` project remote + `db push` — **HOÃN (cần OAuth browser)**
- [ ] Tạo 1 tài khoản GV qua admin API — **HOÃN (sau khi link)**
- [ ] Vercel deploy, preview deploy TẮT HẲN — **HOÃN (cần OAuth browser)**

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
