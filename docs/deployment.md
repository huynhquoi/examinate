# Deployment

> Repo này PUBLIC. Không ghi URL production, project ref, tên tài khoản hay email vào file tracked — giá trị
> thật nằm ở `.env` (gitignore), `.vercel/project.json` (gitignore) và dashboard Vercel/Supabase.

## Frontend

- **Platform:** Vercel — project/account đã link nằm ở `.vercel/project.json` (gitignore)
- **URL production:** xem Vercel Dashboard
- **Deploy command:** `vercel --prod --token "$VERCEL_ACCESS_TOKEN"` (token đọc từ `.env`, KHÔNG commit)
- **Build:** `npm run build` (Vite mặc định, mode production) — env vars lấy từ Vercel Dashboard, KHÔNG dùng `--mode remote` khi build trên Vercel
- **Config:** `vercel.json` ở repo root — SPA rewrite (`/(.*) → /index.html`) vì app dùng `react-router` chế độ browser history (`createBrowserRouter` + `RouterProvider`, xem `src/app.tsx`)
- **Deploy source:** Vercel CLI KHÔNG đọc `.gitignore` — whitelist riêng ở `.vercelignore` (repo root) quyết định file nào lên deployment. Thiếu file mới trong whitelist → build fail trên Vercel (an toàn, không lộ); thừa file nhạy cảm (`.env*`, đề thật) → lộ ra ngoài. Sau deploy, đối chiếu danh sách file thật đã upload qua `GET /v6/deployments/{id}/files`.
- **Environment Variables (Production only):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`
- **Git integration:** CHƯA kết nối GitHub — cố ý, để không có preview deploy tự động. Deploy đi qua Vercel CLI trực tiếp, không qua git push.
- **Git author requirement (Hobby team):** commit đang deploy phải author bằng email của account Vercel, nếu không sẽ bị `BLOCKED` (`TEAM_ACCESS_REQUIRED`). Repo này set `git config user.email` = email account Vercel CỤC BỘ (không phải `--global`) để không ảnh hưởng các repo công ty khác.
- **Preview Deployments:** chưa có cách tắt hẳn qua CLI/API xác nhận được. Vì git chưa kết nối, không có preview tự động từ PR. Nếu sau này kết nối GitHub, cần vào Vercel Dashboard → Project Settings → Git để giới hạn deploy chỉ nhánh `main` trước khi bật.
- **Rollback:** `vercel rollback [deployment-url] --token "$VERCEL_ACCESS_TOKEN"`, hoặc `vercel promote <deployment-id>` trỏ alias về bản cũ.

## Backend (Supabase remote)

- **Project:** `examinate` (ref trong `.env` → `SUPABASE_PROJECT_REF`, region ap-southeast-2)
- **Link:** `supabase link --project-ref "$SUPABASE_PROJECT_REF"` (cần `SUPABASE_ACCESS_TOKEN` đúng account trong `.env`)
- **Migrations:** `supabase db push --password "$DB_PASSWORD"` — password lấy từ `SUPABASE_DB_URL` trong `.env.db-remote`
- **Edge Functions:** `supabase functions deploy` — 15 functions (`practice-join`, `practice-hub`, `student-home`, `practice-start`, `practice-submit`, `practice-history`, `practice-exam`, `dictation-start`, `dictation-submit`, `dictation-history`, `teacher-attempt-detail`, `edit-exam`, `import-exam`, `delete-exam`, `score-conversion`), secrets hệ thống (service_role, anon key, jwks...) tự inject, không cần set tay. Danh sách này là kết quả CUỐI của kế hoạch pivot 5 phase (`plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md`) — code đã ở nhánh, remote chưa deploy hết, xem thứ tự đầy đủ ở mục dưới.
- **Auth config:** `supabase config push` — đồng bộ `[auth]` từ `config.toml` (site_url, enable_signup=false, v.v.). CHÚ Ý: lệnh này push CẢ `[storage]` section, có thể fail nếu tier hiện tại không hỗ trợ (ví dụ vector buckets cần paid tier) — không chặn phần auth, chỉ storage phần đó không áp được (không ảnh hưởng vì app không dùng vector/S3 protocol).
- **Seed:** `npx tsx scripts/import-score-conversion.ts seed/score-conversion.csv --remote` — cần `SUPABASE_SERVICE_ROLE_KEY` trong `.env.db-remote`
- **Verify:** `npm run verify:all:remote` — cần `psql` (`brew install libpq`, thêm `$(brew --prefix libpq)/bin` vào PATH)

## Triển khai remote — kế hoạch pivot luyện tập (phase 01–05, migration `20260924090000` → `20260929090000`)

Plan đầy đủ: `plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md`. Mỗi phase = 1 PR, remote đi RIÊNG theo
thứ tự dưới (04 phụ thuộc cứng 01 nhưng CHỜ 02 merge — hub đổi contract mà dictation dùng chung; sau đó 03 ∥
04 chạy song song an toàn; 05 cần cả 03 và 04). Phase 02–05 chỉ THÊM bảng/cột/RPC (additive) nên không có cửa
sổ hazard "function cũ đọc phải bảng đã drop" như phase 01 — không cần gộp bước xoá function ở các phase đó.

### Phase 01 — gỡ chế độ thi (migration `20260924090000_remove_exam_mode.sql`)

Function thi cũ **VẪN SỐNG trên prod** sau `db push` tới khi bị xoá tường minh — deploy function mới không tự
gỡ function cũ. Chạy liền các bước dưới trong MỘT lần (ngoài giờ học, cửa sổ giữa `db push` và xoá function là
lúc practice-* có thể đọc phải cột/bảng đã drop):

```bash
supabase db push                                   # migration 20260924090000
supabase functions deploy practice-hub practice-start dictation-start edit-exam delete-exam score-conversion
for f in join-exam start-attempt start-listening sync-answers submit-attempt report-stall get-result dev-skip-listening; do
  supabase functions delete "$f" --project-ref "$SUPABASE_PROJECT_REF"; done
supabase functions list --project-ref "$SUPABASE_PROJECT_REF"   # còn đúng 10 function
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote
```

(Phase 00 — bản vá `practice-hub` — đã DONE, deploy prod 2026-09-24, gộp sẵn vào bước trên nếu chưa làm riêng.)

### Phase 02 — tag + hub phân trang + trang đề (migration `20260925090000_exam_tags_and_hub_page.sql`)

```bash
supabase db push                                          # 20260925090000
supabase functions deploy practice-hub practice-exam      # practice-hub bản cũ gọi RPC đã drop → deploy NGAY sau push
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:hub-page:remote && npm run test:schema:remote
```

### Phase 03 — thời lượng + full test 120' + trang kết quả (migration `20260926090000_practice_duration.sql`)

```bash
supabase db push                                          # 20260926090000 (grade RPC có default → bản function cũ vẫn gọi được)
supabase functions deploy practice-start practice-submit practice-history
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:practice:remote
```

### Phase 04 — dictation lưu lượt (migration `20260927090000_dictation_attempts.sql`)

```bash
supabase db push                                          # 20260927090000 (đổi timestamp nếu merge sau 03)
supabase functions deploy dictation-start dictation-submit dictation-history edit-exam delete-exam
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:dictation:remote && npm run test:edit-exam-group:remote
```

### Phase 05 — trang học viên cho GV (migration `20260928090000_teacher_student_activity.sql`)

```bash
supabase db push                                          # 20260928090000 (drop practice_history cũ → deploy frontend ngay sau)
supabase functions deploy teacher-attempt-detail
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:student-activity:remote
```

### Sửa sau review PR #2 (migration `20260929090000_full_test_stale_restart.sql`)

Đồng hồ full test neo vào `elapsedSeconds` của `practice-start`; lượt full dở quá 7200s bị bỏ khi mở lại.
`dictation-start` che từ trong ô (`[]`). Deploy DB trước function: bản `practice-start` mới không phụ thuộc
migration, nhưng client mới cần migration để lượt dở cũ không hết giờ ngay khi mở lại.

```bash
supabase db push                                          # 20260929090000
supabase functions deploy practice-start practice-submit dictation-start
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
```

Sau phase 05, `supabase functions list --project-ref "$SUPABASE_PROJECT_REF"` phải khớp đủ 14 function ở mục
Backend phía trên.

### Chặn dò tên ở `practice-join` (migration `20261208090000_practice_join_throttle.sql`)

Bảng `practice_join_failures` đếm lần nhập tên không khớp roster: quá 8 lần/client/giờ hoặc 20 lần toàn
cục/giờ → 429. Học viên đã có token không bị ảnh hưởng — khoá chỉ chặn định danh mới.

**`db push` TRƯỚC khi deploy function:** function mới ghi vào bảng này trước mọi lần định danh và fail-closed
(500) nếu bảng chưa có — deploy ngược thứ tự là chặn MỌI học viên định danh.

```bash
supabase db push                                          # 20261208090000
supabase functions deploy practice-join
npm run test:schema:remote
```

## Ghi chú

- `.env`, `.env.remote`, `.env.db-remote` đều gitignore — không commit access token/service_role key.
- **Local: function dùng `src/lib/**` trả 503 `BOOT_ERROR` ("Module not found …/src/lib/dictation/marked-text.ts")
  sau `git checkout`/`pull`/`stash`.** CLI bind-mount TỪNG FILE ngoài `supabase/functions/` vào container; git
  thay file bằng inode mới nên mount trỏ vào file đã xoá (Docker Desktop macOS). Không phải lỗi code — chạy
  `docker restart supabase_edge_runtime_examinate`. Ảnh hưởng `dictation-start`, `dictation-submit`,
  `teacher-attempt-detail` (và mọi function import `src/lib`).
- **Remote: `supabase db push` in xong "Applying migration …" rồi treo mãi (0% CPU).** CLI chạy thêm một container
  edge-runtime trích catalog (pg-delta) mà worker không thoát — lỗi CLI (`supabase/pg-toolbelt#312`). Kiểm
  `select version from supabase_migrations.schema_migrations order by version desc limit 5` đã có migration mới
  thì dừng lệnh, rồi `docker ps` tìm container edge-runtime không tên dự án và `docker rm -f` nó. Deploy function
  bằng `supabase functions deploy … --use-api` để không đi qua Docker local.
