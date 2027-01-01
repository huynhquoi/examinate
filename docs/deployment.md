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
- **Edge Functions:** `supabase functions deploy` — 20 functions (`manage-users`, `practice-hub`, `student-home`, `practice-start`, `practice-submit`, `practice-history`, `practice-exam`, `dictation-start`, `dictation-submit`, `dictation-history`, `teacher-attempt-detail`, `edit-exam`, `import-exam`, `delete-exam`, `score-conversion`, `vocab`, `dictation-segments`, `practice-study`, `vocab-books`, `class-question-detail`), secrets hệ thống (service_role, anon key, jwks...) tự inject, không cần set tay. Danh sách này là kết quả CUỐI của kế hoạch pivot 5 phase (`plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md`) — code đã ở nhánh, remote chưa deploy hết, xem thứ tự đầy đủ ở mục dưới.
- **Auth config:** `supabase config push` — đồng bộ `[auth]` từ `config.toml` (site_url, enable_signup=false, v.v.). CHÚ Ý: lệnh này push CẢ `[storage]` section, có thể fail nếu tier hiện tại không hỗ trợ (ví dụ vector buckets cần paid tier) — không chặn phần auth, chỉ storage phần đó không áp được. `config.toml` bật `[storage.s3_protocol]` vì S3 của Supabase LOCAL là kho media local (§ Media bên dưới); push lên thì remote cũng bật S3 protocol — vô hại: media remote ở B2, không có S3 access key Supabase nào được tạo.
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

### Sổ từ (migration `20261216090000_vocab_cards.sql`)

Hai bảng `vocab_decks` + `vocab_cards` (deny-all, chỉ `service_role`) và function `vocab` (plan
`plans/261216-2015-so-tu-vung-va-flashcard/`): lưu từ, bộ từ, và lịch ôn FSRS-6 (`npm:ts-fsrs@6.0.1`, chỉ chạy
trong function — client chỉ gửi mức nhớ). Function import `src/lib/vocab/**` — cùng lưu ý `BOOT_ERROR` local ở mục
Ghi chú.

- **Điều kiện tiên quyết:** runbook B2 (mục Media bên dưới) đã chạy xong VÀ ổn định — smoke B2 đạt,
  `npm run verify:all:remote` xanh, không có báo lỗi audio/ảnh/upload sau đó. Chưa đạt thì KHÔNG chạy mục này.
- **Remote phải PostgreSQL ≥ 15:** FK `on delete set null (deck_id)` (null theo cột) là cú pháp PG 15. Kiểm
  `psql "$SUPABASE_DB_URL" -c 'select version()'` trước `db push`; migration chạy trong transaction nên lỗi cú pháp
  là không áp gì.
- **`db push` TRƯỚC mọi function:** `vocab` đọc/ghi hai bảng mới (chưa có bảng → mọi action 500), và
  `student-home` giờ đếm thẻ đến hạn trong `vocab_cards` — deploy `student-home` trước `db push` là **cả trang chủ
  học viên 500**.
- **Bôi đen lưu từ ở màn xem lại:** thanh lưu từ chỉ hiện khi payload có `examId` (và `groupId` ở dictation) — các
  trường mới chỉ có sau khi deploy lại `practice-submit`, `practice-history`, `teacher-attempt-detail` và
  `dictation-history`. Sót function nào thì thanh lưu vắng mặt lặng lẽ ở màn dùng function đó, không lỗi.
- **Frontend SAU function:** payload mới chỉ THÊM trường; frontend mới chịu được function cũ (thiếu `examId` → ẩn
  thanh lưu, thiếu `stats.vocabDue` → ẩn ô "Ôn hôm nay"), nhưng `/vocab` cần `vocab` đã có trên remote.
- `vocab` khai `verify_jwt = false` trong `supabase/config.toml` (`resolveIdentity()` tự kiểm JWT).
- `npm:ts-fsrs` mới chỉ chạy thử trên edge runtime local: vì import `npm:ts-fsrs` (top-level await) chạy ở MỌI action `vocab`, lỗi tải thư viện làm hỏng cả sổ từ — chạy smoke bên dưới (ôn một thẻ) ngay sau deploy.

```bash
git pull && npm ci                                        # main đã merge feat/vocab-flashcard, CI xanh
psql "$SUPABASE_DB_URL" -c 'select version()'             # >= 15
supabase db push                                          # 20261216090000 — TRƯỚC mọi function
supabase functions deploy vocab student-home practice-submit practice-history teacher-attempt-detail dictation-history
vercel --prod --token "$VERCEL_ACCESS_TOKEN"              # frontend sau function
supabase functions list --project-ref "$SUPABASE_PROJECT_REF"   # đủ 16 (mục "Mượn UI byetoeic" nâng lên 17)
npm run verify:all:remote                                 # gồm test:vocab:remote + lockdown hai bảng mới
```

Smoke trên iPhone + Android thật: tạo bộ → bôi đen ở tab Đáp án, `/history/:id`, kết quả + lịch sử dictation → lưu
vào bộ → `/vocab` → "Ôn tập (N)" của bộ → ôn 2 thẻ → ô "Ôn hôm nay" ở trang chủ giảm số; xoá bộ → thẻ về "Chưa phân
loại", lịch ôn giữ nguyên; GV mở lượt của học viên → bôi đen không có thanh lưu.

**Rollback:** `vercel rollback`; deploy lại bản trước của `student-home` và 4 function xem lại (payload chỉ thêm
trường nên giữ bản mới cũng được); `supabase functions delete vocab`. Hai bảng sổ từ GIỮ NGUYÊN (vô hại, chứa dữ
liệu học viên); bỏ hẳn tính năng = migration mới drop bảng — quyết định riêng.

## Cập nhật đề từ Excel (migration `20261223090000_apply_exam_content_update.sql`)

Một RPC `apply_exam_content_update(jsonb)` (chỉ `service_role`, ghi đè nội dung `questions`/`question_groups` trong MỘT
transaction) và hai action mới của `edit-exam`: `xlsx-preview` / `xlsx-apply` (plan
`plans/261223-2059-cap-nhat-de-tu-excel/`). Không có function hay bảng mới → danh sách 16 function giữ nguyên. Giới
hạn: file ≤ 5 MB (413), chặn khi > 10% ô tiếng Anh khác (422 `wrong_file`), preview cũ (409 `stale_preview`). Panel
khoá khi còn nhóm đang sửa chưa lưu; chỉ phải tick xác nhận khi có đổi đáp án đúng / transcript / xoá trắng.

- **Điều kiện tiên quyết:** mục "Sổ từ" ở trên đã deploy ổn định; `main` đã merge `feat/xlsx-content-update`, CI xanh.
- **`db push` TRƯỚC `edit-exam`:** preview vẫn chạy khi thiếu RPC, nhưng apply 500. **Frontend SAU function:** panel
  mới gọi action chưa có trên function cũ sẽ nhận 400 "action không hợp lệ".
- **`import-exam` deploy cùng:** bước đọc xlsx chuyển sang `_shared/parse-exam-xlsx.ts`, dùng chung với `edit-exam`.
- `edit-exam` giờ import `exceljs` + `scripts/lib/exam-import/**`: cold start nặng hơn, và local gặp `BOOT_ERROR` như
  mục Ghi chú (`docker restart supabase_edge_runtime_examinate`).

```bash
git pull && npm ci
supabase db push                                         # 20261223090000 — TRƯỚC edit-exam
supabase functions deploy edit-exam import-exam
vercel --prod --token "$VERCEL_ACCESS_TOKEN"             # frontend sau function
npm run verify:all:remote                                # gồm test:xlsx-update:remote
```

**Sao lưu trước lần chạy hàng loạt ĐẦU TIÊN** (apply là ghi đè, app không có undo). File chứa nội dung đề có bản quyền →
để NGOÀI repo (repo PUBLIC, NEVER #4), xoá khi không cần nữa:

```bash
mkdir -p ~/examinate-backups
pg_dump "$SUPABASE_DB_URL" --data-only --table=public.questions --table=public.question_groups \
  -f ~/examinate-backups/exam-content-<yymmdd-hhmm>.sql
```

**Smoke prod** (trước khi chạy hàng loạt):
1. Mở trang sửa đề: tải không chậm rõ rệt so với trước (cold start có `exceljs`).
2. Một đề đã nhập: nạp lại FILE GỐC dùng để nhập → phải ra "không có gì thay đổi". Khác 0 thì DỪNG, báo lại (chuẩn hoá
   diff lệch với dữ liệu prod), chưa ghi gì.
3. Cùng đề: nạp file đã làm giàu → preview chỉ có dòng Giải thích (~200 câu), guard ~0%, không bắt tick → ghi → xem tab
   Đáp án bằng một tên học viên test; `/history/:id` của lượt cũ giữ nguyên điểm và Đúng/Sai.

**Chạy hàng loạt (30 đề, từng đề một qua web):** chọn file đã làm giàu của đề đó → đọc preview: chỉ có Giải thích, không
có thay đổi nội dung tiếng Anh, không cảnh báo đáp án/transcript, guard 0% → ghi. Có gì lạ (đổi đáp án, đổi transcript,
guard > 0%, đề không đúng) → KHÔNG ghi, xem lại file. Ghi lại số đề và số câu mỗi đề đã cập nhật (không ghi tên học
viên). Kiểm ngẫu nhiên vài `/history` sau mỗi đợt.

**Rollback:** `vercel rollback`; deploy lại bản trước của `edit-exam` + `import-exam`; migration mới `drop function
apply_exam_content_update(jsonb)` nếu muốn bỏ hẳn (để lại vô hại). Dữ liệu MỘT đề: nạp lại file trước đó (gói nhập
gốc) qua chính tính năng này. Toàn bộ: khôi phục hai bảng từ `pg_dump` — đè lên mọi sửa tay sau lúc dump, nên hỏi chủ dự
án trước.

## Mượn UI byetoeic (migration `20261224090000` → `20261224110000`)

Ba RPC mới (chỉ `service_role`): `practice_hub_tags` (đếm đề theo tag cho chip), thống kê Part + đề trước/sau cho trang
đề, và `dictation_segments_page` (tab "Theo Part" của `/dictation`); một function mới `dictation-segments`
(`verify_jwt = false`, `resolveIdentity()` tự kiểm JWT) và ba function sửa: `practice-hub` (`examCount` cho chip),
`practice-history` (action `part-stats`), `practice-exam` (detail thêm `neighbors`). Danh sách function: 16 → 17
(plan `plans/261224-1010-byetoeic-ui-borrow/`).

- **Điều kiện tiên quyết:** `main` đã merge `feat/byetoeic-ui-borrow`, CI xanh; mục "Cập nhật đề từ Excel" đã ổn định.
- **`db push` TRƯỚC function:** `practice-hub` mới gọi `practice_hub_tags` → thiếu RPC là hub 500; `practice-history`
  cũ trả 400 cho `part-stats`; `dictation-segments` cần RPC của nó.
- **Frontend SAU function:** frontend mới gọi `dictation-segments` và `part-stats` — function cũ trả 404/400. Ngược lại
  an toàn: frontend cũ bỏ qua `examCount`/`neighbors`.

```bash
git pull && npm ci
supabase db push                                                    # 3 migration — TRƯỚC function
supabase functions deploy practice-hub practice-exam practice-history dictation-segments
vercel --prod --token "$VERCEL_ACCESS_TOKEN"                        # frontend SAU function
npm run verify:all:remote                                           # gồm test:exam-detail-stats:remote, test:dictation-segments:remote
```

**Smoke prod** (một tên học viên test): hub — card ngang, chip kèm số đề, panel lịch sử từ `lg`; Full test → Huỷ
(không sinh lượt dở mới) → Bắt đầu; trang đề — 3 ô thống kê, % theo Part khớp trang kết quả, đề trước/sau; `/dictation`
tab "Theo Part" lọc + vào một đoạn; player ở tab Đáp án và dictation (tốc độ giữ qua F5).

**Rollback:** `vercel rollback`; deploy lại bản trước của 3 function sửa; `supabase functions delete
dictation-segments`; các RPC để lại vô hại (bỏ hẳn = migration drop riêng).

## Chế độ Luyện tập + trang chủ mới (migration `20261224120000` → `20261224150000`)

Bốn migration: `study_mode` (bảng `study_sessions`/`study_answers`/`study_checks`, 6 RPC chỉ `service_role`, helper nội bộ
`study_recount_sessions` revoke cả `service_role`) và `student_home_progress` (bảng `vocab_review_events` deny-all + backfill
1 sự kiện/thẻ, RPC `student_home_progress`), `dictation_exam_progress` (RPC tiến độ nghe điền từ theo đề) và `vocab_stats`
(RPC thống kê sổ từ). Một function MỚI `practice-study` (`verify_jwt = false`, học viên đi bằng
`identityToken`); function sửa: `practice-history` (`studySessions`), `practice-exam` (action `wrong`, fallback `neighbors`),
`practice-hub` (fallback tags), `vocab` (`exam-counts`, `stats`, `export` xlsx qua `npm:exceljs`, `list` nhận `examId` + lọc/sắp xếp,
ghi sự kiện ôn), `student-home` (`progress`), `dictation-segments` (action `exam-progress`), `delete-exam` (409
`has_study_sessions`). Danh sách function: 17 → 18. Luyện tập KHÔNG vào `practice_attempts`: không có
điểm, không vào "Điểm cao nhất", % theo Part hay trang GV.

- **Điều kiện tiên quyết:** `main` đã merge nhánh, CI xanh, `npm run verify:all` xanh ở local.
- **`db push` TRƯỚC function:** `practice-study`/`practice-history`/`dictation-segments`/`vocab stats` mới gọi bảng và RPC của
  bốn migration — thiếu là 500; `student-home` thiếu RPC chỉ ẩn thẻ tiến độ; `vocab` mới ghi `vocab_review_events` (lỗi ghi
  chỉ log, không chặn ôn từ).
- **Frontend SAU function:** frontend mới gọi `practice-study`, `practice-exam?action=wrong`, `vocab exam-counts|stats|export`,
  `dictation-segments exam-progress` — function
  cũ trả 400/404. Ngược lại an toàn: frontend cũ bỏ qua các field thêm (`studySessions`, `progress`).
- **Dữ liệu cũ:** không có bước backfill ngoài 1 sự kiện/thẻ đã nằm trong migration; chuỗi ngày/mục tiêu bắt đầu đếm từ lúc deploy.

```bash
git pull && npm ci
supabase db push                                                    # 4 migration — TRƯỚC function
supabase functions deploy practice-study practice-history practice-exam practice-hub vocab student-home delete-exam dictation-segments
vercel --prod --token "$VERCEL_ACCESS_TOKEN"                        # frontend SAU function
npm run verify:all:remote                                           # gồm study-mode, student-home-progress, dictation-exam-progress, vocab-stats
```

Lệnh remote là việc của người vận hành trên máy cá nhân, không chạy từ máy dev này.

**Smoke prod** (một tên học viên test): hub — card có pill/ô hoạt động/Tiếp tục, dialog "Chọn chế độ" hai tab; Luyện tập một
Part: trả lời, Kiểm tra, thấy đáp án + giải thích, F5 chỉ còn câu chưa làm, "Làm lại từ đầu"; `/practice/:id/wrong`; panel
"Lịch sử luyện đề" (thu gọn giữ qua F5, lọc 3 nút) và `/history?mode=study`; Ghi chú (n) → `/vocab?exam=` đúng số thẻ;
trang chủ — banner, chuỗi ngày, 6 ô nhanh, tiến độ; ẩn một đề rồi kiểm `practice-study` chặn nhưng `/history` vẫn xem lại được.

`vocab` giờ kéo `npm:exceljs`: sau deploy mở `/vocab` (danh sách) rồi bấm Xuất xlsx một lần — boot chậm hơn hẳn hay lỗi bundle thì
rollback riêng `vocab`.

**Rollback:** `vercel rollback`; deploy lại bản trước của 7 function sửa; `supabase functions delete practice-study`. Bốn
migration chỉ thêm bảng/RPC nên để lại vô hại (bỏ hẳn = migration drop riêng, mất dữ liệu Luyện tập đã lưu); frontend cũ
chạy bình thường với schema mới.

## Thứ tự deploy đợt phân quyền (3 đợt, đọc trước 6 mục bên dưới)

`supabase db push` đẩy MỌI migration đang chờ trong thư mục, không riêng migration của mục đang đọc. Đứng ở bản mới nhất mà làm
mục đầu tiên là xoá luôn đường đăng nhập bằng tên khi học viên chưa có tài khoản, và không quay lại được. Vì vậy mỗi đợt
**checkout đúng commit, rồi `npm ci`**, thay cho dòng `git pull && npm ci` trong từng mục:

| Đợt | Checkout | Mục cần làm | Điều kiện sang đợt sau |
|---|---|---|---|
| 1 | `git checkout 7030fc9` | "Role và khoá quyền", rồi "Tài khoản học viên" | Smoke Google (a), (b) đúng; đã điền email cho học viên; câu đếm trả 0 |
| 2 | `git fetch origin && git checkout release/phan-quyen-dot-2` (phải là `971879c`) | "Đăng nhập bằng tài khoản" | Chạy ổn vài ngày, không em nào bị chặn; câu đếm vẫn 0 |
| 3 | `git checkout main && git pull` | "Gỡ đăng nhập bằng tên" + "Lớp học" + "Khu admin và người dùng", MỘT lần | |

- **Trước khi merge vào `main`: chạy `npm run verify:all` ở local.** CI chỉ chạy `verify:offline`, không có bài thử phân quyền
  nào; `verify:all:remote` cũng không gọi Edge Function. Gỡ nhầm một cổng role thì CI vẫn xanh.
- **`manage-users` và frontend của đợt 3 phải lên cùng nhau:** server tự sinh mật khẩu và từ chối (400) request kèm mật khẩu. Trang
  cũ còn mở sẽ báo tải lại trang.
- **Đọc file này trên GitHub (nhánh `main`):** checkout commit cũ thì bản trong máy cũng là bản cũ, không có mục này.
- **Trước mỗi `db push`:** `supabase migration list` phải chỉ còn đúng migration của đợt đó đang chờ (đợt 1: `20261225090000`,
  `20261226090000`; đợt 3: `20261227090000`, `20261228090000`, `20261229090000`). Khác thì DỪNG.
- **Đợt 2 KHÔNG dùng `878b683`:** bản đó mất phiên giữa bài là mất hết đáp án và có thể hiện kết quả cho người đăng nhập
  sau. Nhánh `release/phan-quyen-dot-2` là `878b683` cộng các bản vá phiên của frontend, chưa gỡ đường gõ tên ở server. Nhánh
  này chỉ để deploy, KHÔNG merge vào `main`, và giữ nguyên tới khi xong đợt 3.
- **Từ khi có tài khoản không phải admin (sau đợt 1), KHÔNG deploy lại function quản lý bản trước PR** (`score-conversion`,
  `import-exam`, `edit-exam`, `delete-exam`): hai cái đầu ở bản cũ chỉ kiểm "đã đăng nhập" rồi dùng `service_role`, nên học
  viên nào cũng sửa được bảng quy đổi điểm và tạo được đề. Hỏng thì rollback frontend (`vercel rollback`) hoặc sửa tiến.
  Buộc phải quay function về bản cũ thì khoá mọi tài khoản không phải admin trước (Authentication → Users → Ban).
- **Đợt 1 đẩy cả hai migration một lần**, nên khi rollback phải làm cả phần cấp lại quyền ghi `students` ở mục "Tài khoản học
  viên"; dòng rollback của mục "Role và khoá quyền" một mình là chưa đủ.
- **Merge vào `main` bằng `--no-ff`, không squash/rebase:** mã commit ở bảng trên phải còn nguyên.
- **Đợt 3 xoá dữ liệu không dựng lại được** (`students.class_label`, `practice_identity_tokens`, `practice_join_failures`):
  chỉ sửa tiến, không rollback. Sao lưu TRƯỚC `db push`, để file ngoài repo:
  `pg_dump "$SUPABASE_DB_URL" --data-only --table=public.students > ~/students-truoc-dot-3.sql`
- **Đợt 3 chạy liền một mạch, function trước** (trang quản lý lỗi vài phút giữa chừng, trang học viên không ảnh hưởng):

```bash
npm ci
supabase functions deploy
supabase db push
supabase functions delete practice-join
supabase config push                                                # XEM DIFF: trong [auth] chỉ được đổi secure_password_change = true
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote
```

- **Đợt 3, kiểm số học viên theo lớp:** chạy câu đầu TRƯỚC `db push`, câu sau SAU; hai kết quả phải khớp theo từng tên lớp.

```sql
select created_by, lower(btrim(class_label)) as lop, count(*) from students
 where btrim(coalesce(class_label, '')) <> '' group by 1, 2 order by 1, 2;
select c.teacher_id, lower(btrim(c.name)) as lop, count(s.id) from classes c left join students s on s.class_id = c.id
 group by 1, 2 order by 1, 2;
```

## Role và khoá quyền (migration `20261225090000_user_roles.sql`)

Phase 1 của `plans/261224-1908-phan-quyen-admin-teacher-student/`. Thêm bảng `profiles`, hàm `app_role()`/`is_admin()`, siết
policy của `exams`, `students`, `tags`, `exam_tags`; 5 function quản lý gọi `requireRole(['admin'])`. Người dùng không thấy gì
thay đổi. Phải lên prod TRƯỚC khi bật Google hay tạo bất kỳ tài khoản nào không phải admin.

- **Trước `db push`: rà danh sách tài khoản.** Migration biến MỌI hàng `auth.users` thành admin. Chạy
  `select id, email, created_at from auth.users;` trong SQL Editor; tài khoản thử hoặc lạ thì xoá trước ở dashboard.
- **`db push` TRƯỚC function:** function mới đọc `profiles`, thiếu bảng là 500 ở mọi thao tác quản lý. Khoảng giữa an toàn:
  function và frontend cũ không đọc `profiles`, policy mới vẫn cho admin.
- **Frontend SAU `db push`:** guard mới đọc `profiles.role`.

```bash
git pull && npm ci
supabase db push
```

Kiểm ngay: `select role, is_disabled, count(*) from public.profiles group by 1, 2;` phải có ít nhất 1 admin đang bật; đăng nhập
`/teacher`, thấy đủ đề và học sinh. Không thấy thì DỪNG, chưa deploy function.

```bash
supabase functions deploy import-exam edit-exam delete-exam score-conversion teacher-attempt-detail
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                           # gồm user-roles
```

**Smoke prod:** mở một đề để sửa, mở bảng điểm, mở chi tiết một lượt của học viên.

**Tài khoản tạo mới sau migration không có quyền gì** cho tới khi có hàng `profiles`. Cấp hoặc khôi phục admin (SQL Editor):

```sql
insert into public.profiles (user_id, role) select id, 'admin' from auth.users where email = '<email>'
on conflict (user_id) do update set role = 'admin', is_disabled = false;
-- hàng luyện tập của chính người đó (cần từ migration 20261226090000 trở đi)
insert into public.students (full_name, created_by, user_id)
select split_part(email, '@', 1), id, id from auth.users where email = '<email>'
on conflict (user_id) do nothing;
-- người đó từng là học viên thì phải rời lớp (cần từ migration 20261228090000 trở đi)
update public.students set class_id = null where user_id = (select id from auth.users where email = '<email>');
```

**Rollback:** chỉ khi CHƯA cấp tài khoản nào cho học viên: `vercel rollback`, deploy lại bản trước của 5 function, để nguyên
migration (code cũ chạy bình thường với admin). Đã có tài khoản không phải admin thì xem cảnh báo ở "Thứ tự deploy đợt phân
quyền": không quay function quản lý về bản cũ.

## Tài khoản học viên (migration `20261226090000_student_accounts.sql`)

Phase 2 của kế hoạch phân quyền. Thêm `students.user_id`, function MỚI `manage-users` (`verify_jwt = false`, tự kiểm bằng
`requireRole`), 12 function học viên nhận Bearer song song với `identityToken`. Học viên vẫn gõ tên như cũ. Danh sách function:
18 → 19.

- **Điều kiện tiên quyết:** "Role và khoá quyền" ở trên đã lên prod.
- **Google Cloud (làm một lần):** tạo OAuth client loại Web, redirect `https://<project-ref>.supabase.co/auth/v1/callback`; màn
  hình đồng ý External, trạng thái "In production", scope `openid email profile`. Ghi `GOOGLE_OAUTH_CLIENT_ID` và
  `GOOGLE_OAUTH_CLIENT_SECRET` thật vào `.env` máy cá nhân (gitignore). `config push` đọc hai biến này; để giá trị giả là
  Google hỏng trên prod.
- **Chạy liền một mạch:** sau `db push`, frontend cũ không ghi được bảng `students` (trang Học sinh báo lỗi khi thêm/sửa/xoá)
  cho tới khi Vercel lên bản mới.

```bash
git pull && npm ci
supabase db push
supabase functions deploy                                           # manage-users + 12 function học viên
supabase config push                                                # XEM DIFF trước khi đồng ý: Google, enable_confirmations, minimum_password_length = 8 (secure_password_change = true tới đợt 3 mới có)
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                           # gồm student-accounts
```

**Đổi mật khẩu phải có mật khẩu cũ (bật tay, làm được NGAY, không cần chờ deploy):** Dashboard → Authentication → phần cài
đặt mật khẩu của Email, bật tuỳ chọn bắt nhập mật khẩu hiện tại khi đổi mật khẩu (biến Auth
`GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD`; tên trên dashboard có thể khác). Supabase CLI 2.110.0 không có khoá
`config.toml` cho tuỳ chọn này. Riêng `secure_password_change` KHÔNG đủ: đã đo trên Auth local, nó chỉ chặn phiên cũ hơn 24 giờ,
nên ai ngồi vào máy vừa đăng nhập vẫn đổi được mật khẩu. Chưa thử với tài khoản chỉ dùng Google.

**Smoke prod:** cấp tài khoản cho một học viên thử, mở `https://<project-ref>.supabase.co/auth/v1/authorize?provider=google`:
(a) đúng email đã cấp → quay về trang chủ kèm `access_token` trên URL; (b) email lạ → `error_code=signup_disabled` và
Authentication → Users không thêm hàng nào. Khác thì dừng, chưa sang phase 3. (Local đã thử hai ca này với cùng bản Auth và nhà
cung cấp giả.)

**Sau deploy:** điền email cho học viên hiện có ở trang Học sinh. Liệt kê em chưa có tài khoản kèm lần hoạt động gần nhất ở
MỌI chế độ (Thi thử, nghe điền từ, Luyện tập, ôn từ). "Câu đếm trả 0" = không còn dòng nào, hoặc chỉ còn những em chấp nhận
bị chặn:

```sql
select s.id, s.full_name, greatest(
         (select max(started_at) from practice_attempts where student_id = s.id),
         (select max(submitted_at) from dictation_attempts where student_id = s.id),
         (select max(answered_at) from study_answers where student_id = s.id),
         (select max(reviewed_at) from vocab_review_events where student_id = s.id)) as lan_cuoi
  from students s
 where s.user_id is null
 order by lan_cuoi desc nulls last;
```

**Rollback:** `vercel rollback` (frontend) rồi sửa tiến. KHÔNG deploy lại function quản lý bản cũ và KHÔNG cấp lại quyền ghi
`students` cho `authenticated` khi còn tài khoản học viên: bản cũ coi mọi tài khoản đăng nhập được là giáo viên. Muốn quay hẳn
về trước thì xoá hoặc khoá hết tài khoản không phải admin trước.

## Đăng nhập bằng tài khoản (phase 3, chỉ frontend)

Không có migration, không deploy function. Form gõ tên biến mất: học viên chưa có email trong hệ thống là **bị chặn ngoài cửa**.

- **Điều kiện tiên quyết:** "Tài khoản học viên" đã lên prod, đã smoke Google (a) và (b), và câu đếm ở mục đó trả **0** (hoặc
  chỉ còn những em chấp nhận bị chặn).
- Vercel → Environment Variables (Production): `VITE_GOOGLE_LOGIN_ENABLED=1`, rồi `vercel --prod`.
- **Smoke prod:** Google đúng email → thấy đủ lịch sử, sổ từ, chuỗi ngày cũ; Google email lạ → "Email này chưa được cấp tài
  khoản"; mật khẩu sai → một thông báo chung; mở link từ Zalo → thấy dòng nhắc dùng Chrome/Safari.
- **Cả lớp chung một Wi-Fi** bị báo "Đăng nhập quá nhiều lần": Auth giới hạn 150 lần đăng nhập + làm mới token/5 phút/IP. Đợi 5
  phút, hoặc nâng `token_refresh` trong `config.toml`.
- **Rollback:** `vercel rollback`; server vẫn nhận đường gõ tên cho tới phase 4.

## Gỡ đăng nhập bằng tên (migration `20261227090000_remove_name_identity.sql`)

Xoá `practice-join`, `practice_identify` và hai bảng token/chặn dò tên. 12 function học viên chỉ còn nhận JWT. Số function: 19 → 18.

- **KHÔNG quay lại được bằng `vercel rollback`:** bảng token bị xoá. Chỉ làm khi phase 3 đã chạy ổn vài ngày.
- **Điều kiện tiên quyết:** câu đếm ở mục "Tài khoản học viên" trả **0**. Khác 0 thì cấp tài khoản cho các em đó trước.
- **Function TRƯỚC, `db push` SAU:** function cũ đọc `practice_identity_tokens`; xoá bảng trước là lỗi với tab cũ.

```bash
git pull && npm ci
supabase functions deploy
supabase db push
supabase functions delete practice-join
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote
```

**Smoke prod:** học viên đang đăng nhập mở lại trang vẫn vào được; `practice-join` trả 404.

## Lớp học (migration `20261228090000_classes.sql`)

Thêm bảng `classes`, `students.class_id`; quyền xem học viên chuyển từ "người tạo" sang "giáo viên của lớp".

- `class_label` cũ tự thành lớp thật do người tạo học viên làm chủ; em không có `class_label` nằm ở "Chưa xếp lớp", chỉ admin thấy.
- **Chạy liền một mạch:** giữa lúc deploy function và Vercel, trang Học sinh cũ không thêm được học viên (thiếu `classId`).

```bash
git pull && npm ci
supabase db push
supabase functions deploy manage-users teacher-attempt-detail
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                           # gồm classes
```

**Smoke prod:** `/admin/classes`: đủ lớp cũ, đúng số học viên; mở một lớp, bấm vào một em xem được lịch sử.

## Khu admin và người dùng (migration `20261229090000_admin_users.sql`)

Trang đề, bảng điểm, dashboard, công cụ, học viên, lớp chuyển sang `/admin/*` (link `/teacher/…` cũ tự chuyển). Giáo viên ở `/` như học
sinh, thêm menu Quản lý lớp học. Thêm trang Người dùng.
Migration xoá cột `students.class_label` (đã thành lớp thật ở mục trên).

```bash
git pull && npm ci
supabase db push
supabase functions deploy manage-users
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                           # gồm admin-list-users
```

**Smoke prod:** mở link cũ `/teacher/exams` → sang `/admin/exams`; Người dùng → Tạo người dùng → Giáo viên (thử), đăng nhập bằng tài khoản đó:
vào `/`, thấy thêm menu Quản lý lớp học, mở `/admin/exams` bị chặn. Đăng nhập Google bằng admin → vào thẳng `/admin`.

- **Giáo viên đầu tiên:** Người dùng → Tạo người dùng → Giáo viên (email Google, hoặc kèm mật khẩu hiện một lần). Giáo viên nhận lớp đang có:
  Lớp học → nút Chuyển giáo viên trên thẻ lớp.
- **Vô hiệu nhầm:** Người dùng → menu ⋯ → Bật lại. Nhầm chính admin (chỉ xảy ra khi sửa SQL): câu cấp admin ở mục "Role và khoá quyền".
- **Tài khoản "Thiếu hồ sơ"** là phần sót lại khi tạo tài khoản bị lỗi giữa chừng; xoá ở menu ⋯ rồi tạo lại.

## Deploy gộp một lần: PR #14 → #26, bản sửa lỗi sau review và học phí (migration `20261230090000` → `20270119090000`)

Prod đang ở bản PR #13 thì làm **một lượt theo khối này**, không chạy lệnh trong từng mục bên dưới. Các mục đó chỉ còn dùng để
smoke, rollback và đọc lưu ý riêng.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # đúng 25 dòng chờ: 20261230090000 … 20270119090000
supabase db push                                         # TRƯỚC function
supabase functions deploy vocab-books vocab edit-exam manage-users import-exam student-home delete-exam class-question-detail
vercel --prod --token "$VERCEL_ACCESS_TOKEN"             # frontend sau cùng
npm run verify:all:remote
```

- Số dòng chờ khác 25: dừng lại, đối chiếu với `supabase/migrations` rồi mới `db push`.
- `db push` lỗi giữa chừng: đừng deploy function hay frontend. Sửa xong chạy lại `db push`, nó chỉ chạy phần còn chờ.
- Xong thì làm phần **Smoke prod** của từng mục bên dưới, theo thứ tự từ trên xuống.

## Sổ ghi chú giáo viên (migration `20261230090000_teacher_question_notes.sql`)

Chỉ làm SAU khi xong đợt 3 phân quyền: migration dùng `app_role()`, và merge sớm hơn thì `db push` của đợt 3 thấy thêm một
migration ngoài danh sách. Không có Edge Function nào đổi.

```bash
git checkout main && git pull && npm ci
supabase migration list                                             # deploy riêng mục này thì chỉ chờ 20261230090000; lên cả đợt thì dùng khối gộp ở trên
supabase db push
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                           # gồm test:teacher-notes
```

**Smoke prod:** giáo viên mở Luyện tập một Part → Công cụ giáo viên → Sổ ghi chú, viết vài chữ, đợi "Đã lưu", tải lại trang vẫn còn.
Học viên không thấy nút Công cụ giáo viên.

- **Rollback:** `vercel rollback` là đủ, bảng để lại vô hại. Đừng xoá bảng: mất hết ghi chú đã viết.

## Sổ từ vựng dùng chung (migration `20261231090000` → `20270101090000`)

Admin nhập sổ từ bằng Excel ở `/admin/vocab-books`, học viên học ở `/vocab/books`. Deploy sau hoặc cùng đợt với Sổ ghi chú
giáo viên. File Excel để ngoài repo, app không lưu lại file.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20261231090000, 20270101090000; lên cả đợt thì dùng khối gộp ở trên
supabase db push                                         # TRƯỚC function
supabase functions deploy vocab-books vocab edit-exam    # edit-exam: báo lỗi ngay khi file Excel vượt 5 MB
vercel --prod --token "$VERCEL_ACCESS_TOKEN"             # frontend sau function
npm run verify:all:remote                                # gồm test:vocab-books và lockdown hai bảng mới
```

- **Nhập MỘT file trước**, xem thời gian chạy và log function `vocab-books`, ổn rồi mới nhập các file còn lại.
- **Sổ mới hiện ngay cho học viên.** Nghĩa và mẹo phần lớn do AI viết: đọc lướt vài chục từ mỗi file TRƯỚC khi nhập. Phát hiện
  sai sau đó thì sửa trong Excel rồi nhập lại cùng tên sổ (từ đợt "Đề thi và sửa từ trong sổ" ở dưới còn sửa được từng từ
  trên web); tiến độ học viên giữ nguyên.
- **Đổi tên file = sổ mới.** Tên sổ lấy từ tên file, sửa được trước khi nhập; sai tên là tạo thêm một sổ, không cập nhật sổ cũ.

**Smoke prod:** nhập lại chính file vừa nhập phải báo không có thay đổi. Học viên mở sổ, bấm thẻ để lật, chấm vài từ, thấy tiến
độ tăng và từ đến hạn vào lượt ôn; thêm một từ vào bộ riêng. Thử lật thẻ trên iPhone thật. Admin ẩn sổ thì sổ biến khỏi
`/vocab/books`, từ đã học vẫn ôn được.

- **Rollback:** ẩn các sổ là học viên hết thấy; `vercel rollback` nếu lỗi giao diện. Giữ nguyên migration và bản mới của `vocab`:
  bản cũ sẽ hiện từ của sổ lẫn vào "Chưa phân loại".

## Trang Tổng quan và Người dùng (migration `20270102090000_admin_overview_and_people.sql`)

`/admin` thành trang Tổng quan. Trang Học viên gộp vào Người dùng (`/admin/students` chuyển sang `/admin/users?role=student`,
trang chi tiết một em giữ nguyên). Chọn nhiều học viên rồi Xếp lớp. Deploy sau hoặc cùng đợt với Sổ ghi chú giáo viên và Sổ
từ vựng dùng chung.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270102090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC function
supabase functions deploy manage-users                   # thêm action move-students
vercel --prod --token "$VERCEL_ACCESS_TOKEN"             # frontend sau function
npm run verify:all:remote                                # gồm test:admin-overview
```

- **Frontend đang chạy vẫn dùng được giữa `db push` và Vercel:** migration chỉ THÊM hàm (`admin_people`, `admin_people_page`,
  `admin_overview`), không đổi hay xoá `admin_list_users`, `admin_list_students`. Bản `manage-users` mới giữ các action cũ.
- **Đừng deploy Vercel trước:** thiếu migration thì Tổng quan và Người dùng báo lỗi, thiếu function thì Xếp lớp trả
  "action không hợp lệ.".

**Smoke prod** (dùng học viên thử):
- Admin đăng nhập vào thẳng `/admin`; các ô số và dòng "việc cần làm" mở đúng danh sách đã lọc.
- Link cũ `/admin/students` sang Người dùng, lọc Học viên; bấm tên một em vào được trang chi tiết.
- Tick vài học viên thử → Xếp lớp → cột Lớp đổi đúng.
- Menu ⋯: em chưa có tài khoản có "Cấp tài khoản"; em đã có thì vào "Tài khoản" để tạo mật khẩu mới.
- Giáo viên mở `/admin` vẫn bị chặn, trang lớp của mình dùng bình thường.

- **Rollback:** `vercel rollback` là đủ. Giữ nguyên migration và `manage-users` mới, bản cũ không gọi phần thêm vào.

## Đề thi và sửa từ trong sổ (migration `20270103090000_exam_review_and_word_edit.sql`)

Trang Đề thi có hàng loạt Hiện/Ẩn, gắn tag và lọc "Cần kiểm tra"; nhập đề chia bước, có ô "Ẩn đề sau khi nhập"; mỗi sổ từ có
trang riêng để tìm và sửa từng từ. Deploy sau hoặc cùng đợt với mục Tổng quan và Người dùng ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270103090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC function
supabase functions deploy import-exam vocab-books        # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"             # frontend sau cùng
npm run verify:all:remote                                # gồm test:exam-review
```

- **Giữ đúng thứ tự.** Ô "Ẩn đề sau khi nhập" cần cả migration lẫn `import-exam` mới; thiếu một trong hai thì đề vừa nhập HIỆN
  với học viên, kèm đáp án. Trang nhập có bước ẩn bù khi server không xác nhận cờ, nhưng đó chỉ là lưới đỡ.
- **`vocab_book_apply` có thêm tham số thứ 4 `p_expected` (mặc định null):** `vocab-books` bản cũ gọi 3 tham số vẫn chạy
  sau `db push`. Bản mới cần migration (thiếu thì lỗi 500), và trả 409 `stale_preview` khi sổ đổi sau lúc xem trước.
- **`admin_list_users`, `admin_list_students` CỐ Ý chưa drop:** app mới còn gọi `admin_list_users`; `admin_list_students`
  app không gọi nữa nhưng frontend cũ trên prod có thể còn gọi tới khi lên Vercel.

**Smoke prod:**
- Nhập một đề có tick "Ẩn đề sau khi nhập": đề mang nhãn Đã ẩn, không có ở `/practice` và `/dictation` của học viên thử.
- Trang Đề thi: bấm "Cần kiểm tra", chọn vài đề rồi gắn tag.
- Mở một sổ từ, sửa nghĩa một từ, học viên mở sổ thấy nghĩa mới. Chọn lại file Excel cũ của sổ: bản xem trước báo từ đó sẽ bị
  ghi đè. Đừng bấm nhập nếu muốn giữ bản sửa.

- **Rollback:** `vercel rollback` là đủ. Giữ nguyên migration và function mới, bản cũ không gửi các trường thêm vào.

## Trang lớp và thống kê luyện tập (migration `20270104090000_class_practice_stats.sql`)

Danh sách lớp thành bảng, chi tiết lớp có ba tab Học viên / Tiến độ / Thống kê, trang Luyện tập của admin (nay tên "Học tập") lọc được theo thời
gian, lớp, Part và số lượt trả lời. Deploy sau hoặc cùng đợt với hai mục ở trên. Không có Edge Function nào đổi.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270104090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-stats
```

- **Đẩy frontend trước migration** thì trang Học tập và tab Thống kê báo lỗi, cột "7 ngày qua" của bảng lớp hiện "—". Danh
  sách lớp, học viên và tiến độ vẫn dùng được.
- **Số liệu trang Học tập sẽ khác bản cũ, không phải lỗi:** lượt làm bài của giáo viên và admin không còn được tính, và câu
  hay sai xếp theo tỷ lệ sai (từ 10 lượt trả lời) thay vì số lần sai.
- Admin chỉ thấy số liệu của đề do mình tạo, còn giáo viên thấy mọi đề lớp mình làm. Có đề của admin khác thì hai bên lệch nhau.
  Cột "7 ngày qua" của bảng lớp và thẻ "Bài thi đã nộp" ở Tổng quan đếm trên MỌI đề, nên cũng có thể cao hơn trang Học tập.
- `practice_dashboard_overview` vẫn đang dùng ở trang học viên. `practice_top_wrong_questions` app không gọi nữa, CỐ Ý chưa
  drop vì frontend cũ còn gọi tới khi lên Vercel.

**Smoke prod:**
- Admin mở Học tập, chọn 30 ngày và một lớp; mở tab Thống kê của đúng lớp đó, chọn 30 ngày: số bài nộp phải bằng nhau.
- Bấm một câu Part 2 trong bảng Câu hay sai: chỉ có A, B, C và Bỏ qua.
- Đăng nhập giáo viên: tab Thống kê không có ô chọn lớp.

- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Giao bài cho lớp (migration `20270105090000_assignments.sql`)

Giáo viên và admin giao đề hoặc sổ từ có hạn cho lớp, học viên thấy ở trang chủ. Deploy sau hoặc cùng đợt với ba mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270105090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC function và Vercel
supabase functions deploy student-home delete-exam vocab-books
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:assignments, KHÔNG gồm verify:assignments (chỉ chạy local)
```

- **Đúng thứ tự trên.** Frontend lên trước migration thì tab Bài giao và trang `/admin/assignments` báo lỗi. Ba function lên
  trước migration thì gọi bảng/RPC chưa có.
- **Đề hoặc sổ đang giao không xoá được** (409, thông báo ghi tên lớp). Xoá bài giao trước, hoặc ẩn đề/sổ thay vì xoá.
- **Nhập lại sổ từ với ít từ hơn** có thể làm số từ "đã học" của bài giao giảm, vì chỉ đếm từ còn trong sổ. Học viên xoá thẻ
  từ của mình cũng vậy: bài đã xong có thể thành chưa xong, vì trạng thái không lưu mà tính lại từ thẻ đang có. Thêm từ vào
  sổ cũng có thể làm bài xong nhờ "học hết sổ" thành chưa xong.
- `practice_dashboard_overview` và `practice_top_wrong_questions` CỐ Ý vẫn giữ trong DB.

**Smoke prod (dùng lớp thử có một tài khoản học viên thử):**
- Giáo viên giao một Part 5, hạn ngày mai. Học viên thử thấy "Bài được giao" ở trang chủ và bấm vào đúng đề.
- Học viên nộp Thi thử Part 5: trang chủ ghi "Đã xong", tab Bài giao ghi 1/1.
- Ẩn đề đó: học viên không còn thấy bài giao, giáo viên thấy "Đang ẩn, học viên không thấy". Bật lại đề, rồi xoá bài giao thử.

- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration và function.

## Biểu đồ hoạt động ở Tổng quan (migration `20270106090000_admin_learning_activity.sql`)

Tổng quan có bộ lọc lớp và thời gian, biểu đồ hoạt động, tỷ lệ đúng theo Part. Không đổi Edge Function nào. Deploy sau hoặc cùng
đợt với các mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270106090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:admin-activity
```

- **Đừng deploy Vercel trước:** thiếu migration thì biểu đồ và Bài nộp gần đây báo lỗi, thẻ Bài thi đã nộp hiện "—", thẻ Lớp học
  thiếu hai dòng "có / chưa có học viên". Frontend cũ chạy bình thường với DB mới,
  vì `admin_overview` chỉ thêm khoá.
- **Smoke prod:** mở `/admin`, đổi lớp và "30 ngày qua", số ở thẻ Bài thi đã nộp bằng tổng phần Thi thử của biểu đồ.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Trang Người dùng: trạng thái và ô số (migration `20270107090000_admin_people_status.sql`)

Trang Người dùng có ô số bấm được, lọc theo trạng thái tách khỏi vai trò, thanh hàng loạt ở đáy và menu "Tạo người dùng". Không
đổi Edge Function nào. Deploy sau hoặc cùng đợt với các mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270107090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:admin-people
```

- **Đừng deploy Vercel trước:** thiếu migration thì trang Người dùng báo lỗi. Frontend cũ chạy bình thường với DB mới, vì
  `admin_people_page` vẫn còn.
- **Smoke prod:** bấm từng ô số, bảng lọc đúng theo ô (ô từ 20 trở xuống thì số hàng bằng số trên ô, hơn thì phân trang); mở
  link cũ `/admin/users?role=no-account` thì tự đổi sang lọc trạng thái; bấm Tạo người dùng → Học viên, chọn lớp, dán một tên
  rồi đóng khi chưa thêm thì phải hỏi lại.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Chi tiết học viên (migration `20270108090000_student_detail.sql`)

Trang chi tiết học viên (`/admin/students/:id` và `/students/:id`) có đầu trang mới, năm tab nằm trong URL, biểu đồ điểm, nhãn cho
câu hay sai và danh sách bài giao. Bốn hàm mới, không đổi Edge Function nào. Deploy sau hoặc cùng đợt với các mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270108090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:student-detail
```

- **Đừng deploy Vercel trước:** thiếu migration thì đầu trang, tab Tổng quan, nhãn câu hay sai và tab Bài giao báo lỗi, tab
  Hồ sơ trống. Migration chỉ thêm hàm mới nên frontend cũ chạy bình thường với DB mới.
- `practice_weak_questions` app không gọi nữa, CỐ Ý chưa drop vì frontend cũ còn gọi tới khi lên Vercel.
- **Smoke prod:** mở một học viên đã có lượt cả đề, xem điểm và biểu đồ; F5 ở từng tab vẫn đứng đúng tab; bấm "Giao bài cho lớp" thấy
  dòng ghi số học viên sẽ nhận bài rồi đóng lại; đăng nhập giáo viên, mở link một học viên lớp khác thì chỉ thấy câu "Học viên
  này không thuộc lớp của bạn."
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Từ vựng, lịch hoạt động và ghi chú học viên (migration `20270109090000_student_vocab_calendar_notes.sql`)

Trang chi tiết học viên thêm tab Từ vựng, lịch hoạt động 12 tuần ở tab Tổng quan và ghi chú ở tab Hồ sơ. Lượt ôn từ bắt đầu
lưu mức chấm. **Khác các mục trên: có đổi function `vocab`.**

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270109090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC function
supabase migration list                                  # 20270109090000 phải có ở cột Remote rồi mới chạy tiếp
supabase functions deploy vocab
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:student-vocab, test:student-notes
```

- **Đừng deploy function `vocab` trước migration:** thiếu cột `rating` thì mỗi lần ôn từ không ghi được nhật ký. Lỗi này chỉ
  nằm trong log của function, học viên vẫn ôn bình thường nhưng chuỗi ngày và mục tiêu bị thiếu, và không khôi phục được.
- **Đừng deploy Vercel trước migration:** tab Từ vựng, lịch hoạt động và ghi chú báo lỗi.
- Migration lên trước, function cũ vẫn chạy: nhật ký có đủ, chỉ để trống mức chấm.
- Thẻ "Mức nhớ khi ôn" hiện "Chưa đủ dữ liệu" cho tới khi học viên có 20 lượt ôn sau khi deploy. Đó không phải lỗi.
- **Smoke prod:** ôn một thẻ từ bằng tài khoản thử chưa ôn từ nào hôm nay (cả ngày ôn chỉ tính một việc), mở học viên đó ở
  trang quản lý thì ô hôm nay trên lịch phải tăng. Thêm rồi sửa một ghi chú bằng admin; đăng nhập giáo viên của lớp thì đọc
  được ghi chú đó nhưng không có nút Sửa, Xoá; quay lại admin xoá ghi chú thử.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration và function.

## Danh sách lớp và tab Tổng quan của lớp (migration `20270110090000_class_overview.sql`)

Danh sách lớp có ô số, thẻ, tìm kiếm và lọc Đang dạy / Đã kết thúc. Trang lớp thêm tab Tổng quan, tab Học viên chọn được nhiều em
để chuyển lớp, đưa ra khỏi lớp hoặc xuất Excel. **Có đổi function `manage-users`.** Deploy sau hoặc cùng đợt với các mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270110090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC function và Vercel
supabase functions deploy manage-users
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-overview
```

- **Đừng deploy Vercel trước:** thiếu migration thì danh sách lớp và trang lớp báo lỗi; thiếu function mới thì nút "Đưa ra khỏi
  lớp" báo lỗi. Frontend cũ chạy bình thường với DB và function mới.
- **Số "có học 7 ngày qua" ở danh sách lớp có thể khác bản cũ, không phải lỗi:** giờ tính cùng một cách với tab Tiến độ.
- Link lớp cũ không có `?tab=` giờ mở tab Tổng quan thay vì Học viên.
- **Smoke prod (dùng lớp thử):** ba số ở "Cần xử lý" bấm vào phải ra danh sách đúng bằng số đó; kết thúc lớp thì mất nút Giao bài,
  mở lại thì có lại; giáo viên đưa một em thử ra khỏi lớp thì em biến khỏi danh sách, rồi admin xếp lại lớp cho em.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration và function.

## Bảng Tiến độ và trang kết quả bài giao (migration `20270111090000_class_progress_assignment_results.sql`)

Bảng Tiến độ thêm số ngày học, mức thay đổi điểm, mục tiêu điểm, bài giao đã xong và nút chọn cột. Bài giao hiện dạng thẻ, có trang
kết quả riêng, giao lại hoặc giao cho nhiều lớp một lần, xuất Excel. **Không đổi Edge Function nào.** Deploy sau hoặc cùng đợt với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270111090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-results
```

- **Đừng deploy Vercel trước:** thiếu migration thì giao bài, trang kết quả và đặt mục tiêu báo lỗi, bảng Tiến độ hiện thiếu số.
  Frontend cũ chạy bình thường với DB mới.
- Điểm ở trang kết quả là điểm của lượt đầu tiên làm xong bài sau lúc giao, có thể thấp hơn điểm cao nhất của em. Không phải lỗi.
- **Smoke prod (dùng lớp thử):** đặt mục tiêu cho một em ở bảng Tiến độ thì đầu trang chi tiết em đó hiện cùng số; mở một bài giao,
  số Đúng hạn + Trễ + Chưa làm phải bằng Tất cả; xuất Excel mở được; giao một bài cho hai lớp thử rồi xoá cả hai.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Thông báo trong app (migration `20270112090000_notifications.sql`)

Chuông ở đầu trang cho cả ba role: học viên biết bài mới giao, đổi hạn, còn 24 giờ; giáo viên biết có em làm xong và bài hết hạn.
Migration bật `pg_cron` và đặt job `notification-scan` chạy mỗi 5 phút. **Không đổi Edge Function nào.** Deploy sau hoặc cùng đợt
với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270112090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:notifications
```

- **Đừng deploy Vercel trước:** thiếu migration thì chuông luôn trống và mở ra báo chưa tải được. Frontend cũ chạy bình thường với DB mới.
- `db push` báo không có quyền tạo `pg_cron`: bật extension đó ở Dashboard → Integrations → Cron, rồi chạy lại.
- **Xem job có chạy không** (SQL Editor). Job lỗi không ảnh hưởng việc giao bài, chỉ mất lời nhắc, nên phải tự kiểm:

```sql
select jobid, schedule, active from cron.job where jobname = 'notification-scan';
select d.status, d.return_message, d.start_time, d.end_time - d.start_time as took
  from cron.job_run_details d join cron.job j using (jobid)
 where j.jobname = 'notification-scan' order by d.start_time desc limit 10;
```

- `cron.job_run_details` không tự dọn, thêm khoảng 288 dòng mỗi ngày. Lâu lâu dọn tay:
  `delete from cron.job_run_details where end_time < now() - interval '30 days';`
- **Smoke prod (dùng lớp thử):** giao một bài thì chuông của học viên trong lớp hiện số 1, bấm vào tới đúng bài; em nộp xong thì tối đa
  5 phút sau (cộng 2 phút làm mới) giáo viên của lớp thấy thông báo và bấm vào tới trang kết quả. Xoá bài giao thì thông báo mất theo.
- Bài đã giao trước khi deploy không có thông báo "bài mới". Đó là chủ ý, không phải lỗi.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration. Muốn ngừng quét: `select cron.unschedule('notification-scan');`. Đặt lại:
  `select cron.schedule('notification-scan', '*/5 * * * *', 'select public.notification_scan()');`

## Phân tích học tập của lớp (migration `20270113090000_class_learning_analytics.sql`)

Tab Thống kê của lớp thành Phân tích học tập: xu hướng điểm, ma trận học viên theo Part, câu cần chữa kèm nội dung và em làm sai.
**Có một Edge Function mới: `class-question-detail`** (trả đáp án và giải thích, xem `CLAUDE.md` §8). Deploy sau hoặc cùng đợt với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270113090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC function và Vercel
supabase functions deploy class-question-detail
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-analytics
```

- Frontend cũ chạy bình thường với DB mới: ba hàm thống kê cũ chỉ thêm tham số có mặc định và thêm cột.
- **Đừng deploy Vercel trước:** thiếu migration thì xu hướng điểm, ma trận theo Part và bộ chọn Lần đầu / Gần nhất báo lỗi (kể cả ở
  `/admin/practice` khi đã chọn lớp), cột "Học viên sai" hiện `undefined / undefined`; trang Tổng quan và số liệu mọi học viên vẫn
  chạy. Thiếu function thì chỉ phần chi tiết câu báo lỗi.
- Các function khác không cần deploy lại: `_shared/exam-payload.ts` chỉ đổi thành export thêm hai hằng số.
- **Smoke prod (dùng lớp thử):** mở tab Phân tích học tập của một lớp đã có bài Thi thử; tổng đúng / đã trả lời của một cột trong ma trận
  bằng dòng Part đó ở bảng Theo Part; bấm một câu thấy đáp án, giải thích, nghe được audio nếu là Part 1–4; đăng nhập giáo viên lớp khác,
  mở thẳng URL lớp này thì không xem được.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration và function.

## Ngày học của lớp và điểm đầu vào (migration `20270114090000_class_dates_entry_scores.sql`)

Lớp có ngày bắt đầu và ngày kết thúc dự kiến; học viên có điểm đầu vào do giáo viên nhập. **Không đổi Edge Function nào.** Deploy sau
hoặc cùng đợt với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270114090000 (và các migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-dates
```

- **Đừng deploy Vercel trước:** web mới đọc hai cột ngày trong danh sách lớp, thiếu migration thì mọi trang cần danh sách lớp báo lỗi.
  Frontend cũ chạy bình thường với DB mới.
- **Smoke prod (dùng lớp thử):** menu bánh răng của lớp → "Ngày học", đặt hai ngày, đầu trang lớp hiện đúng hai ngày vừa nhập; ở trang chi
  tiết một học viên thử, nhập Nghe và Đọc thì tổng tự cộng, lưu xong tải lại vẫn còn; xoá đi thì về "Chưa có".
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Báo cáo học tập (migration `20270115090000_learning_reports.sql`, `20270115100000_learning_report_data.sql`)

Tab "Báo cáo" ở trang chi tiết học viên: tạo bản nháp, viết nhận xét, chốt, rồi in ra PDF bằng trình duyệt. **Không đổi Edge Function
nào, không lưu file PDF nào.** Deploy sau hoặc cùng đợt với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270115090000, 20270115100000 (và migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:learning-reports và test:learning-report-data
```

- **Đừng deploy Vercel trước:** thiếu migration thì tab "Báo cáo" báo lỗi. Frontend cũ chạy bình thường với DB mới.
- **Smoke prod (dùng học viên thử):** tạo một bản nháp, viết một nhận xét, tải lại vẫn còn; bấm in thì bản xem trước không có menu của app
  và có dấu "Bản nháp"; thử in một lần từ Chrome và một lần từ Safari. Ở Safari dùng bản nháp dài nhiều trang và xem dấu "Bản nháp"
  có ở mọi trang không (dấu là ảnh nền). Bản đã chốt không xoá được, nên chỉ chốt trên học viên thử.
- **Soát tên giáo viên TRƯỚC khi chốt báo cáo thật:** báo cáo in tên giáo viên lấy từ `students.full_name`, mà tài khoản có từ trước có thể
  đã được điền bằng phần trước `@` của email (`20261226090000_student_accounts.sql`). Bản đã chốt giữ tên lúc chốt. Xem bằng SQL Editor,
  sai thì sửa (app không có chỗ đổi tên giáo viên):
  ```sql
  select distinct s.user_id, s.full_name from classes c join students s on s.user_id = c.teacher_id;
  update students set full_name = '<họ tên đúng>' where user_id = '<user_id>';
  ```
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration (xoá bảng là mất các báo cáo đã chốt).

## Lịch học của lớp (migration `20270116090000_class_schedule.sql`, `20270116100000_class_schedule_rpc.sql`, `20270116110000_class_session_rpc.sql`, `20270116120000_class_sessions_calendar.sql`)

Tab "Lịch học" ở trang lớp: đặt lịch cố định và số buổi dự kiến, xem lịch tháng, dời, huỷ, thêm buổi. Trang Lớp học có thêm thẻ "Lịch dạy hôm nay"
và kiểu xem "Lịch" gộp mọi lớp. **Không đổi Edge Function nào.**
Deploy sau hoặc cùng đợt với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270116090000, 20270116100000, 20270116110000, 20270116120000 (và migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-schedule
```

- **Đừng deploy Vercel trước:** thiếu migration thì danh sách lớp lỗi (web mới đọc cột `planned_sessions`). Frontend cũ chạy bình thường
  với DB mới; chỉ khi lớp đã có lịch thì hộp "Ngày học" của web cũ báo nhầm "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu", không hỏng dữ liệu.
- **Lớp đang có:** không tự có lịch, "Ngày học" vẫn dùng như trước. Đặt lịch xong thì ngày kết thúc do app tính từ buổi cuối.
- **Smoke prod (dùng lớp thử):** đặt lịch T3, T5, T7 lúc 19:00, 36 buổi; dời một buổi, huỷ một buổi, xem ngày kết thúc lùi lại;
  mở trang Lớp học, bấm "Lịch", thấy buổi của lớp thử đúng ngày giờ;
  xoá lịch thì tab về trạng thái chưa có lịch.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration (xoá bảng là mất lịch của các lớp).

## Điểm danh (migration `20270117090000_class_attendance.sql`)

Giáo viên điểm danh từng buổi (Có mặt / Nghỉ kèm lý do) trong tab "Lịch học", ở khối "Chưa điểm danh" của tab Tổng quan, hoặc từ popup tự hiện
khi tới giờ học. **Không đổi Edge Function nào.** Deploy sau hoặc cùng đợt với mục ở trên.

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270117090000 (và migration của mục trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-attendance
```

- **Đừng deploy Vercel trước:** thiếu migration thì khối "Chưa điểm danh" và nút điểm danh không có dữ liệu, popup không hiện. Frontend cũ chạy bình thường với DB mới.
- **Buổi cũ:** đặt lịch có ngày bắt đầu trong quá khứ thì các buổi đã qua không bị tính là "Chưa điểm danh", nhưng vẫn mở từ lịch để điểm danh được.
- **Lớp đã có điểm danh thì không xoá được** (cũng như không xoá được lịch của lớp đó), dùng "Kết thúc lớp".
- **Smoke prod (lớp thử, tài khoản giáo viên):** thêm một buổi bắt đầu sau vài phút, tới giờ popup hiện (app hỏi lại mỗi 5 phút, muốn thấy ngay thì tải lại trang); bấm "Để sau", 10 phút sau hiện lại;
  lưu một em nghỉ có lý do, mở lại buổi đó thấy đúng; xoá điểm danh. Đăng nhập bằng admin và học viên thì không có popup.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration (xoá bảng là mất điểm danh).

## Thời gian học tập trong báo cáo (migration `20270118090000_learning_report_attendance.sql`)

Báo cáo học tập có thêm mục "4. Thời gian học tập": số buổi có mặt, số buổi nghỉ và lý do từng buổi. **Không đổi Edge Function nào.**
Deploy sau hoặc cùng đợt với hai mục "Lịch học" và "Điểm danh" ở trên (hàm mới đọc hai bảng của các mục đó).

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270118090000 (và các migration ở trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:learning-report-data và test:learning-reports
```

- **Làm `db push` và Vercel liền nhau**, xong thì tải lại các tab đang mở rồi mới chốt báo cáo. Có migration mà frontend còn cũ thì trang không hiện mục
  mới, nhưng bản chốt đã chép cả điểm danh và lý do nghỉ, không sửa hay xoá được. Ngược lại, thiếu migration thì báo cáo chỉ không có mục mới.
- **Báo cáo đã chốt trước đợt này không đổi:** không có mục mới, Nhận xét vẫn là mục 4. Muốn có thì "Tạo bản mới từ bản này".
- **Lý do nghỉ và ghi chú được in ra**, phụ huynh đọc được. Sửa điểm danh sau khi chốt không làm đổi bản đã chốt.
- **Smoke prod (lớp thử):** điểm danh một em nghỉ có lý do, tạo bản nháp báo cáo có kỳ chứa buổi đó, thấy đúng ngày giờ và lý do; xem trước bản in; xoá bản nháp.
- **Rollback:** `vercel rollback` là đủ, giữ nguyên migration.

## Học phí (migration `20270119090000_class_tuition.sql`)

Tab Học phí trong lớp, trang Học phí chung (`/classes/tuition`, `/admin/tuition`) và hai file Excel. **Không đổi Edge Function nào.**

```bash
git checkout main && git pull && npm ci
supabase migration list                                  # chờ: 20270119090000 (và các migration ở trên nếu chưa lên)
supabase db push                                         # TRƯỚC Vercel
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote                                # gồm test:class-tuition
```

- **Đừng deploy Vercel trước:** thiếu migration thì tab và trang Học phí chỉ báo lỗi. Frontend cũ chạy bình thường với DB mới.
- **Mọi lớp đang có bắt đầu ở "Chưa đặt"**, không ai bị tính là còn nợ cho tới khi giáo viên đặt mức.
- **Lớp đã có khoản đóng hay hoàn thì không xoá được**, kể cả khi mọi khoản đã huỷ; dùng "Kết thúc lớp".
- **Smoke prod (lớp thử, tài khoản giáo viên):** chỉ đặt mức học phí và một mức riêng, xem trang Học phí chung và mở hai file Excel, rồi bỏ mức đã đặt.
  Ghi khoản đóng trên prod là để lại một dòng không xoá được, chỉ thử khi chấp nhận giữ lớp thử. Đăng nhập học viên thì không thấy học phí ở đâu.
- **Rollback:** `vercel rollback` là đủ. GIỮ bảng và cột: xoá là mất sổ thu.

## Media (Backblaze B2)

Audio + ảnh đề nằm ở **một bucket B2 private, chỉ cho prod**, qua S3 API (plan
`plans/261208-1612-chuyen-media-sang-backblaze-b2/`). Local KHÔNG dùng B2: dùng S3 protocol của Supabase local,
cùng đường code, chỉ khác env. DB lưu object key `<examId>/<file>`, không lưu URL.

| Biến | Remote (B2) — Edge Function secrets + `.env.db-remote` | Local — `supabase/functions/.env` |
|---|---|---|
| `MEDIA_S3_ENDPOINT` | `https://s3.<region>.backblazeb2.com` | `http://127.0.0.1:55321/storage/v1/s3` |
| `MEDIA_S3_INTERNAL_ENDPOINT` | **không đặt** | `http://host.docker.internal:55321/storage/v1/s3` |
| `MEDIA_S3_REGION` | region của bucket | `local` |
| `MEDIA_S3_BUCKET` | tên bucket B2 | `exam-media` |
| `MEDIA_S3_ACCESS_KEY_ID` / `MEDIA_S3_SECRET_ACCESS_KEY` | keyID / applicationKey (key chỉ cấp cho 1 bucket) | từ `supabase status -o env` |
| `VITE_MEDIA_ORIGIN` (frontend, công khai) | Vercel env Production = origin của `MEDIA_S3_ENDPOINT` | bỏ trống |

- **Local:** sau `npm run db:start` lần đầu, `npm run media:local-env` ghi `supabase/functions/.env` (mode 600,
  gitignore, không in giá trị), rồi khởi động lại `npx supabase functions serve`. `INTERNAL_ENDPOINT` chỉ có ở
  local: function chạy trong Docker, `127.0.0.1` là chính container, mà SigV4 ký cả Host.
- **`VITE_MEDIA_ORIGIN`** chỉ `vite.config.ts` đọc (CSP `img-src`/`media-src`/`connect-src`). Thiếu trên Vercel =
  CSP chặn hết audio/ảnh trên prod dù `npm run dev` vẫn chạy (dev không có CSP). Giá trị sai dạng → build fail;
  build trên Vercel (`VERCEL=1`) mà bỏ trống → cũng fail.
- **Secrets remote** đọc từ file, không gõ secret trên dòng lệnh, và KHÔNG đưa `MEDIA_S3_INTERNAL_ENDPOINT` lên:

```bash
tmp=$(mktemp) && grep -E '^MEDIA_S3_(ENDPOINT|REGION|BUCKET|ACCESS_KEY_ID|SECRET_ACCESS_KEY)=' .env.db-remote > "$tmp" \
  && supabase secrets set --env-file "$tmp"; rm -f "$tmp"
supabase secrets list                              # chỉ hiện tên + digest
```

- **Script vận hành** (đều đọc `.env.db-remote` khi có `--remote`, chỉ in TÊN biến khi thiếu):
  - `npm run verify:media-private:remote` — PUT/GET `Range`/URL không ký/list/xoá trên một object thử `_verify/…`
    (tên có dấu cách, ngoặc, nháy, `ă`). Chạy được trên bucket trống.
  - `npm run media:cors -- --remote --origin <origin production>` — PutBucketCors (GET/HEAD/PUT, header
    `content-type`) rồi thử preflight thật như trình duyệt. Key bucket không có quyền sửa CORS (401/403) → script
    in sẵn lệnh B2 CLI dự phòng để chạy MỘT LẦN bằng master key; sau đó kiểm bằng `--check`.
  - `npm run media:migrate -- --remote [--apply]` — copy media Supabase Storage → B2 (mặc định dry-run). Chỉ copy
    key DB tham chiếu, bỏ qua key đã có, chạy lại an toàn. Exit 0 khi mọi key có trên Supabase đều đã có trên B2.
    Key DB tham chiếu mà Supabase không có → cảnh báo "hỏng từ trước", không chặn.

### Runbook chuyển media sang B2 (máy cá nhân, một đợt)

Máy dev chỉ có env local; mọi bước chạm B2/prod chạy trên máy đã đăng nhập Supabase CLI + Vercel. Code mang qua
bằng git, không copy thư mục.

0. Bucket B2 đúng cấu hình CLAUDE.md §9 (Private, lifecycle "Keep only the last version", key chỉ cấp cho bucket
   này, Caps & Alerts). Bucket đã tạo 2026-12-08 — chỉ kiểm lại trên dashboard.
1. Merge PR `feat/media-backblaze-b2` (CI xanh). `git pull`, `npm ci`.
2. `.env.db-remote` đủ 5 biến `MEDIA_S3_*` (endpoint phải `https://`) và các biến `SUPABASE_*`.
3. **Thử B2 trước khi đụng dữ liệu:** `npm run verify:media-private:remote`. Fail → dừng, chưa có gì trên prod bị
   đổi.
4. `npm run media:cors -- --remote --origin <origin production>` → phải ra "✓ CORS bucket đúng".
5. `npm run media:migrate -- --remote`, đọc dry-run (bucket còn trống nên dry-run exit 1 kèm `npm ERR` — đúng như
   dự kiến), rồi `--apply` → phải ra ✓ (exit 0). Lỗi mạng giữa chừng thì chạy lại tới khi ✓.
6. Secrets: lệnh `supabase secrets set` ở trên.
7. Vercel → Environment Variables (Production): thêm `VITE_MEDIA_ORIGIN` **trước** lần build ở bước 8.
8. **Cửa sổ deploy (tối muộn) — frontend TRƯỚC các function ký media.** Frontend mới đọc được cả path tương đối
   (function cũ) lẫn URL tuyệt đối (function mới); frontend cũ thì ghép URL tuyệt đối thành link hỏng và CSP cũ
   chặn origin B2. Function mới chạy trước frontend mới = toàn bộ audio/ảnh hỏng tới khi Vercel build xong:
   - còn migration chưa push (vd `20261208090000_practice_join_throttle`) → `supabase db push` TRƯỚC;
   - `supabase functions deploy student-home practice-join` — hai function KHÔNG ký media: frontend mới cần
     `student-home` (trang `/`) có sẵn, `practice-join` đi ngay sau migration của nó;
   - `vercel --prod`;
   - ngay sau đó `supabase functions deploy` (toàn bộ functions). Giữa lệnh này và `vercel --prod` đừng
     upload/thay media ở trang GV: frontend mới chờ `url`, function cũ còn trả `token` → upload báo lỗi (không
     ghi gì sai, làm lại sau là được);
   - ngay sau đó chạy lại `npm run media:migrate -- --remote --apply` — bắt media GV upload lên Supabase giữa
     bước 5 và lúc deploy;
   - tab đang mở từ trước `vercel --prod` giữ bundle + CSP cũ (link hỏng, chặn origin B2) khi function mới đã
     lên: học viên/GV F5 là xong.
9. Smoke: học viên mở Part 1 → audio phát, tua được, ảnh hiện; lịch sử dictation → audio + ảnh; GV thay ảnh ở
   trang sửa đề → ảnh mới hiện, object mới nằm trên B2 (không phải Supabase Storage). DevTools Console không có
   lỗi CSP hay 403 nào từ origin B2.
10. `npm run verify:all:remote`.

**Rollback:** `git revert` rồi deploy lại functions + frontend. Media cũ vẫn nguyên ở bucket Supabase `exam-media`
(giữ ít nhất 2 tuần; xoá là quyết định riêng). Mọi media thêm SAU khi chuyển chỉ nằm trên B2 → mất khi rollback:
đề import mới, VÀ ảnh/audio GV thay ở trang sửa đề (key mới `<examId>/<uuid>-<tên>`, group đó sẽ trỏ vào key không
có trên Supabase). Rollback càng muộn càng mất nhiều — quyết định sớm sau smoke.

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
