# Handoff — merge PR #8 + #9, chuẩn bị deploy từ máy cá nhân (2026-12-15)

Đọc file này trên máy cá nhân trước khi setup/deploy. Máy công ty chỉ có env local, mọi bước chạm prod chạy ở máy
cá nhân. Runbook gốc: `docs/deployment.md` → "Runbook chuyển media sang B2" (file này tóm tắt + ghi chú thêm).

## 1. Trạng thái `main`

- Mọi PR đã merge (#1 → #9, không PR nào đóng mà không merge). Nhánh feature đã xoá cả local lẫn GitHub; repo chỉ
  còn `main`.
- `main` có: #8 chặn dò tên ở `practice-join` (migration `20261208090000_practice_join_throttle.sql`), #9 media
  sang Backblaze B2 qua S3 presigned URL, và 3 bản sửa sau review (mục 2).
- **Chưa deploy gì từ đợt merge 2026-12-08 trở đi** (#5, #6, #7, #8, #9). Một lần `supabase functions deploy`
  toàn bộ + `vercel --prod` phủ hết, nhưng phải đúng thứ tự ở mục 4.
- Kiểm trên `main`: `tsc -b` sạch, eslint 0 lỗi, `verify:offline` 534 PASS; CI xanh trên đúng cây code đã merge.
  Verify chạm function thật (local, S3 của Supabase local) đều xanh. **Chưa chạy với bucket B2 thật.**
- File `plans/reports/handoff-261208-1047-ui-polish-session.md` cố ý để NGOÀI git (không commit).

## 2. Đã làm hôm nay

**Review PR #9** (review thường + một lượt red-team độc lập, chạy verify với function thật ở local):
không có lỗi chặn merge. Ba điểm đã sửa và merge:

| Vấn đề | Sửa |
|---|---|
| Runbook cũ deploy functions TRƯỚC Vercel → frontend cũ ghép URL tuyệt đối thành link hỏng, CSP cũ chặn origin B2: hỏng toàn bộ audio/ảnh trong cửa sổ deploy | Runbook bước 8: frontend TRƯỚC các function ký media (mục 4) |
| `listKeys` chỉ giải 5 entity có tên; server trả `'` thành `&#39;` → liệt kê sai key → `delete-exam` xoá DB mà sót file trên B2 | Giải cả `&#N;` / `&#xN;`, một lượt |
| URL PUT ký sẵn không giới hạn dung lượng; B2 không thẻ, vượt free tier = chặn media của mọi người | Chặn file > 50 MB ngay trên trình duyệt, trước khi xin URL (trang nhập đề + trang sửa đề) |

Chấp nhận, không sửa (biết để theo dõi):
- `signMediaPaths` giờ luôn trả URL (ký HMAC, không hỏi bucket) → file thiếu thành link 404 thay vì `null`, mất
  log "file KHÔNG có trong bucket". Chỗ duy nhất còn báo key hỏng là dry-run của `media:migrate`.
- Giới hạn 50 MB chỉ ở client; gọi thẳng URL PUT vẫn vượt được (chỉ GV có URL, TTL 2 giờ).
- Giá B2: Class B (GET/HEAD) miễn phí theo trang giá chính thức (đổi từ 2026-05) — câu trong CLAUDE.md §6 đúng.

**Tác giả commit cho Vercel:** Vercel Hobby chỉ deploy commit có tác giả là email account Vercel (mail cá nhân),
sai là `TEAM_ACCESS_REQUIRED`. Máy công ty clone lại hôm 2026-12-08 nên mất cấu hình → 93 commit trên `main` mang
mail công ty. Đã:
- đặt `git config --local user.email` = mail cá nhân cho repo này ở máy công ty (global vẫn mail công ty);
- merge #8, #9 bằng `git merge --no-ff` ở local rồi push `main` (nút Merge của GitHub tạo merge commit mang mail
  công ty). GitHub tự đánh dấu PR merged;
- KHÔNG viết lại 93 commit cũ: Vercel chỉ xét commit đang deploy, viết lại = force-push `main` của repo public.

Thứ tự trên `main`: `b887267` merge #8 → `ade21c3` gộp main vào nhánh #9 (giải conflict `package.json`,
`docs/deployment.md`) → `a9adf7b` README 37 script verify → `10aab34` merge #9 → commit chứa file này.

## 3. Setup máy cá nhân

1. `git checkout main && git pull && npm ci`
2. `git log -1 --format=%ae` phải ra mail cá nhân. Nếu máy cá nhân chưa đặt: `git config --local user.email <mail account Vercel>`.
3. Env (copy từ `*.example` cạnh mỗi file, KHÔNG commit):

| File | Cần có | Mới so với lần deploy trước |
|---|---|---|
| `.env` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`, `VERCEL_ACCESS_TOKEN` | `SUPABASE_PROJECT_REF` (#8 — lệnh trong docs dùng `"$SUPABASE_PROJECT_REF"`) |
| `.env.remote` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_MEDIA_ORIGIN` | `VITE_MEDIA_ORIGIN` = origin của endpoint B2 |
| `.env.db-remote` | `SUPABASE_DB_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MEDIA_S3_ENDPOINT` (https), `MEDIA_S3_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_S3_ACCESS_KEY_ID`, `MEDIA_S3_SECRET_ACCESS_KEY` | 5 biến `MEDIA_S3_*` |

4. Vercel → Environment Variables (Production): thêm `VITE_MEDIA_ORIGIN`. Thiếu → build trên Vercel FAIL (cố ý).
5. Công cụ: Supabase CLI đã login + `supabase link --project-ref "$SUPABASE_PROJECT_REF"`, Vercel CLI, `psql`
   (cho `verify:all:remote`).
6. Bucket B2 kiểm lại trên dashboard theo CLAUDE.md §9: Private, lifecycle "Keep only the last version", key chỉ
   cấp cho bucket này, Caps & Alerts.

## 4. Deploy (một đợt, tối muộn)

Trước cửa sổ deploy (chưa đổi gì trên prod):
1. `npm run verify:media-private:remote` — fail thì DỪNG.
2. `npm run media:cors -- --remote --origin <origin production>` → "✓ CORS bucket đúng". Key bucket không có quyền
   sửa CORS (401/403) → script in sẵn lệnh B2 CLI chạy một lần bằng master key, rồi kiểm bằng `--check`.
3. `npm run media:migrate -- --remote` (dry-run, exit 1 vì bucket trống là đúng) → `--apply` tới khi ✓ exit 0.
4. Secrets: lệnh `supabase secrets set --env-file` trong `docs/deployment.md` § Media (KHÔNG đưa
   `MEDIA_S3_INTERNAL_ENDPOINT` lên).

Cửa sổ deploy — đúng thứ tự này:
```bash
supabase db push                                   # 20261208090000 (bảng chặn dò tên) — TRƯỚC practice-join
supabase functions deploy student-home practice-join   # không ký media; frontend mới cần student-home
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
supabase functions deploy                          # toàn bộ 15 functions
npm run media:migrate -- --remote --apply          # bắt media GV upload lên Supabase trước lúc deploy
```
- Giữa `vercel --prod` và `functions deploy` toàn bộ: đừng upload/thay media ở trang GV (upload sẽ báo lỗi, không
  ghi sai gì).
- `practice-join` mới fail-closed (500 với MỌI học viên) nếu thiếu bảng → `db push` phải xong trước.
- Tab mở từ trước `vercel --prod`: F5 là xong.

Sau deploy:
- Smoke: học viên mở Part 1 → audio phát, tua được, ảnh hiện; lịch sử dictation có audio + ảnh; GV thay ảnh ở
  trang sửa đề → object mới nằm trên B2; DevTools không có lỗi CSP/403 từ origin B2.
- `npm run verify:all:remote`; `supabase functions list` khớp 15 function ở mục Backend của `docs/deployment.md`.

Rollback: `git revert` + deploy lại functions + frontend. Bucket Supabase cũ giữ ≥ 2 tuần; media thêm SAU khi
chuyển chỉ có trên B2 → mất khi rollback. Quyết định sớm sau smoke.

## 5. Lưu ý cho lần sau

- Merge PR: làm ở local (`git merge --no-ff origin/<nhánh>` + push `main`) với mail cá nhân, KHÔNG bấm Merge trên
  GitHub — nếu lỡ, thêm một commit mang mail cá nhân lên đầu `main` trước khi `vercel --prod`.
- Nhập hàng loạt ~70 đề lên remote CHỈ sau khi runbook trên xong; audio mono 64 kbps.
- Xoá bucket Supabase `exam-media` cũ là quyết định riêng, sau ≥ 2 tuần ổn định.

## Câu hỏi còn mở

- Key bucket B2 có quyền `PutBucketCors` không — chỉ biết khi chạy bước 2.
- B2 trả `'` trong ListObjects dạng nào — `verify:media-private:remote` (key có `'`, `ă`) sẽ xác nhận; code đã xử
  lý cả dạng tên lẫn dạng số.
- Máy cá nhân có deploy gì sau 2026-09-25 không — nếu có, thứ tự ở mục 4 vẫn đúng (deploy lại toàn bộ là an toàn).
