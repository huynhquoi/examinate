# Phase 06 — Docs + runbook triển khai

## Context Links
- [CLAUDE.md](../../CLAUDE.md) §2, §6, §9 · [docs/deployment.md](../../docs/deployment.md)
- Memory: `vercel-deploy-pending` (các functions `dictation-history`, `teacher-attempt-detail`, `student-home` chưa deploy)

## Overview
- Priority: P1. Status: done phần docs + review (2026-12-15); PR, merge và runbook remote theo lệnh user. Phụ thuộc: 02–05.
- Cập nhật tài liệu cho khớp kiến trúc mới. Viết runbook deploy có thứ tự. **Chỉ deploy khi user ra lệnh.**

## Key Insights
- **Thứ tự deploy bị kẹp:**
  - Frontend `main` hiện tại cần các functions mới (`student-home`…), nên functions phải lên trước.
  - Functions mới trả URL tuyệt đối. Frontend cũ ghép `SUPABASE_URL` vào URL tuyệt đối thành link hỏng, nên frontend phải lên ngay sau.
  - Cách xử lý: deploy **functions rồi frontend liền nhau**, vào lúc không ai đang luyện (tối muộn).
- Rollback:
  - `git revert` rồi redeploy cả hai. Media cũ vẫn còn ở Supabase.
  - Đề import **sau** khi chuyển chỉ nằm trên B2, nên mất nếu rollback. Chấp nhận.

## Requirements
**CLAUDE.md**
- NEVER #1: thêm `MEDIA_S3_SECRET_ACCESS_KEY` vào cùng luật với `service_role`.
- NEVER #3: "bucket B2 private + presigned URL".
- §6:
  - mục Signed URL đổi thành presigned S3, TTL 3h giữ nguyên;
  - mục cuối "Dùng Supabase Storage. Chuyển R2 sau…" đổi thành "Media ở Backblaze B2 qua S3 API; local dùng S3 protocol của Supabase local; đổi nhà cung cấp = đổi env";
  - mục Chi phí: B2 10 GB miễn phí, egress miễn phí tới 3 lần dung lượng lưu, khuyến nghị mono 64 kbps.
- §9 checklist: bucket B2 Private, lifecycle "Keep only the last version", CORS chỉ origin prod, key giới hạn 1 bucket, Caps & Alerts ở $0.

**docs/deployment.md**
- Mục mới "Media (Backblaze B2)":
  - bảng env;
  - `supabase secrets set --env-file <file chỉ chứa MEDIA_S3_*>`, **không** đưa `MEDIA_S3_INTERNAL_ENDPOINT` lên remote;
  - lệnh CORS và migrate;
  - gotcha `supabase config push` bật S3 protocol trên remote (vô hại, ghi lại để biết).
- Sửa dòng `config push` hiện có ("app không dùng … S3 protocol").

## Runbook remote (dán vào `docs/deployment.md`)
Chạy trên **máy cá nhân của user** (đã đăng nhập Supabase CLI + Vercel). Máy dev chỉ có env local (quyết định 2026-12-15): code viết và thử ở đó, mang qua bằng git — không copy thư mục (dễ mang theo `.env`/media).
1. Merge PR `feat/media-backblaze-b2` vào `main`. CI phải xanh. Trên máy cá nhân: `git pull`, `npm ci`.
2. `.env.db-remote` có đủ 5 biến `MEDIA_S3_*` và các biến `SUPABASE_*` (user tự điền).
3. **Thử B2 trước khi đụng dữ liệu:** `npm run verify:media-private:remote` (PUT/GET `Range`/URL không ký/LIST/DELETE trên object thử `_verify/`, tên có dấu cách, ngoặc, nháy và `ă`). Đây là lần đầu code chạy với B2. Fail → dừng, sửa code, push, pull lại. Chưa có gì trên prod bị đổi.
4. `npm run media:cors -- --remote --origin <origin production>`. Script tự thử preflight như trình duyệt. Key bucket bị 403 → script in sẵn lệnh B2 CLI dự phòng (chạy bằng master key), rồi kiểm lại bằng `--check`.
5. `npm run media:migrate -- --remote`, đọc dry-run, rồi chạy lại với `--apply`. Phải ra ✓ (exit 0); lỗi mạng giữa chừng thì chạy lại tới khi ✓ (key đã có được bỏ qua). Cảnh báo "key DB tham chiếu nhưng không có trên Supabase" là hỏng từ trước, không chặn — ghi lại để xem sau.
6. `supabase secrets set --env-file <file tạm chỉ chứa MEDIA_S3_*>` (5 biến, không có INTERNAL), xoá file tạm ngay sau.
7. Thêm `VITE_MEDIA_ORIGIN` vào Vercel → Environment Variables (Production) **trước** lần build ở bước 8.
8. **Cửa sổ deploy (tối muộn):**
   - còn migration chưa push (vd PR #8 `practice_join_throttle`) → `supabase db push` **trước**: `practice-join` mới fail-closed nếu thiếu bảng;
   - `supabase functions deploy` cho toàn bộ functions (gồm cả các functions đang chờ từ PR #5/#6/#8);
   - ngay lập tức `vercel --prod` (CLI đã đăng nhập, không cần token);
   - ngay sau đó chạy lại `npm run media:migrate -- --remote --apply`: bắt media GV upload lên Supabase trong khoảng giữa bước 5 và lúc deploy (chỉ copy key còn thiếu).
9. Smoke:
   - học viên mở Part 1 → audio phát, tua được, ảnh hiện;
   - lịch sử dictation → audio + ảnh;
   - GV thay ảnh ở trang sửa đề → ảnh mới hiện, object mới nằm trên B2.
10. `npm run verify:all:remote`
11. Cập nhật memory `vercel-deploy-pending`. Đặt lịch xem lại sau ≥ 2 tuần để quyết định xoá bucket Supabase cũ (quyết định riêng, hỏi user).

## Related Code Files
- Sửa: `CLAUDE.md`, `docs/deployment.md`, `plan.md` (status từng phase)

## Todo List
- [x] CLAUDE.md §2/§6/§9
- [x] docs/deployment.md: mục Media + runbook
- [x] Review code bằng agent `reviewer` trước khi mở PR
- [ ] PR → CI xanh → merge (theo lệnh user)
- [ ] Runbook remote (theo lệnh user)

## Kết quả (2026-12-15)
- CLAUDE.md: tech stack; NEVER #1 thêm `MEDIA_S3_SECRET_ACCESS_KEY`; NEVER #3 bucket B2 private + presigned (bucket
  Supabase cũ vẫn private tới khi xoá); §6 "Presigned URL (S3)" (GET 3h, PUT 2h ký kèm Content-Type, gotcha
  RFC 3986), chi phí B2, đoạn "Media ở Backblaze B2"; §9 checklist bucket B2.
- docs/deployment.md: mục "Media (Backblaze B2)" (bảng env, local, secrets từ file, 3 script vận hành) + runbook
  (bước 0 kiểm bucket … bước 10) + rollback. Dòng `config push` giải thích S3 protocol.
- README (tiếng Anh): stack, bullet media/upload, sơ đồ (B2 ra khỏi khối Supabase), bước `media:local-env`, hàng
  env `supabase/functions/.env`, roadmap. **Không** sửa số "35 TypeScript verification scripts" (PR #8 cũng sửa
  dòng đó → tránh conflict; cập nhật sau khi cả hai merge).
- Grep: không còn câu nào nói media nằm ở Supabase Storage, trừ migrate/rollback/bucket cũ. Không thêm URL prod,
  project ref, email, tên tài khoản. Journal cũ giữ nguyên (lịch sử).
- Gate cuối: `verify:offline` 534 PASS, `verify:all` exit 0 (1590 PASS, gồm `verify:media-private`).
- Review toàn nhánh ([reviewer-261215-2110-final-branch.md](reports/reviewer-261215-2110-final-branch.md)), 0
  critical/high:
  - M1 (sửa): rollback mất cả media GV thay ở trang sửa đề sau khi chuyển, không chỉ đề import mới — ghi rõ.
  - M2 (sửa): build trên Vercel (`VERCEL=1`) thiếu `VITE_MEDIA_ORIGIN` → build fail (trước đó im lặng ship CSP
    chặn hết media). Đã thử: thiếu → fail; có → origin vào đủ 3 directive; build local không đổi. Smoke thêm
    "Console không lỗi CSP/403".
  - M3 (sửa): §9 ghi rõ không thẻ nên vượt free tier = media bị chặn giữa chừng; giá giao dịch ghi ngày đọc;
    runbook thêm bước 0 kiểm cấu hình bucket.
  - L1/L2 (sửa): dry-run trên bucket trống exit 1 là đúng; tab mở từ trước deploy cần F5.
  - Bỏ qua: L3 (URL preview trang sửa đề hết hạn sau 3h — chỉ GV, refetch là hết), L4 (`verify:lockdown` vẫn
    probe bucket Supabase cũ — đúng khi bucket còn làm đường rollback).
- Merge với PR #8: conflict 1 dòng `verify:all` trong `package.json` (lấy bản #8 rồi nối
  ` && npm run verify:media-private`) và dòng `config push` gần các dòng ref ở `docs/deployment.md` (giữ cả
  `"$SUPABASE_PROJECT_REF"` của #8 lẫn câu S3 protocol). Nên merge #8 trước đợt chuyển.

## Success Criteria
- Tài liệu không còn câu nào nói media nằm ở Supabase Storage, trừ phần ghi chú về bucket cũ chờ xoá.
- Smoke ở bước 8 qua hết.

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| Học viên đang làm bài đúng lúc deploy | Deploy tối muộn. Học viên chỉ cần F5 là nhận URL mới |
| Egress B2 vượt 3 lần dung lượng lưu (không có thẻ thì bị chặn tải) | Theo dõi Caps & Alerts. Nhập đề mới ở mono 64 kbps (plan nhập hàng loạt) |
| Vượt 10 GB lưu trữ | Khoảng 28 MB/đề ở 64 kbps, tức chừng 350 đề mới chạm. Ghi lại ở §6 |

## Security Considerations
- `supabase secrets set` đọc từ file, không gõ secret trên dòng lệnh (tránh lưu vào lịch sử shell).
- Không deploy preview (§9).

## Next Steps
- Plan nhập hàng loạt ~70 đề: đẩy lên remote theo đường B2.
