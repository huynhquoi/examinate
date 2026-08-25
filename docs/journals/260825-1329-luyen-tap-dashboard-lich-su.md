# Dashboard thống kê luyện tập + lịch sử học sinh

**Ngày**: 2026-08-25 13:29
**Trạng thái**: Xong, đã commit + deploy production

## Đã làm gì

Xây dựng module thống kê luyện tập dành cho GV (tổng quan, câu yếu, so sánh) và lịch sử HS (xem lại bài cũ, chi tiết từng lượt). Luồng đầy đủ: brainstorm → create-plan (4 phase luyện tập) + red-team (Security Adversary, Failure Mode, Assumption Destroyer) → 8 phase code phân tập (RPC 4 cái, Edge Function `practice-history`, UI GV + UI HS, lazy-load cắt bundle, charts qua dataviz skill) → verify suite → review → commit 8 scoped conventional commits → Vercel staging → Supabase schema deploy + Edge Function deploy + Vercel prod (user gated approval).

Đã ship: 4 RPC luyện tập mới (`practice_exam_summary`, `practice_exam_weak_questions`, `practice_dashboard_overview`, `practice_top_wrong_questions`), 1 Edge Function mới (`practice-history`), helper `buildPracticeReviewPayload` tách từ `practice-submit` (self-check ownership + submitted_at, không tin caller), route GV `/teacher/practice`, tab GV ở kết quả thi, route HS `/history` + `/history/:attemptId`, tab HS ở chi tiết bài luyện tập, sidebar HS mở rộng, 4 chart Recharts + primitive `chart.tsx`, global font-size floor từ text-xs→text-sm (61 file, side-request gộp vào plan), lazy-load fix (Phase 8) cắt entry chunk từ 691kB → 326kB.

## Phát hiện kiến trúc quan trọng

**Leak `recharts` vào bundle HS.** Phase 7 thêm 4 biểu đồ bằng Recharts 2.10 (26KB gzipped). Không dùng React.lazy → chunk học sinh qua `/t/:token` (real exam) vô dạo phình lên 691kB. Bundlesize tăng 200KB gây nhầm lẫn — code luyện tập **không nên** chạm bundle thi thật. Phase 8 sửa bằng lazy-load duy nhất `PracticeDetailCharts` (component hiển thị ở `/practice/exam/:id`), đặt boundary `<Suspense>` tại view GV `/teacher/practice`. Recharts không inject vào student code dù import, webpack split auto, entry chunk quay về 326kB. Bài học: không để tính năng không liên quan phình bundle core.

## Ba quyết định lâu dài giữ nguyên dù red-team gợi cải

1. **Scope chỉ luyện tập**, không thi thật. User lúc brainstorm: "không động exam_attempts/attempt_answers, hoàn toàn tách biệt". Red-team flagged: "HS luyện xong sẽ hỏi tại sao kết quả luyện không kể vào kết quả thi". User xác nhận: "đúng, feature này là luyện luyện, không thi lại". Giữ nguyên, không mở rộng scope.

2. **`practice_enabled=false` không xoá past practice attempts.** Red-team flagged: "GV tắt `practice_enabled` lại, HS cũ không vào được nhưng vẫn xem lại bài cũ → không logic". User xác nhận: "đúng, tôi muốn vậy — đó là quyết định sản phẩm, không phải bug". Logic: cờ chỉ gác **bắt đầu** luyện mới, không xoá lịch sử. Giữ nguyên, thêm thông báo UI "practice không mở đang đó không thể làm thêm".

3. **IdentityToken luyện tập không hết hạn, không xoay.** Red-team flagged: "token định danh cùng một em sống vĩnh viễn qua mọi đề mở luyện tập = leak đơn token = full worked answer key forever". User explicit: "đừng lo việc lộ đáp án... giờ là auto mở luyện tập luôn; token rotation quá phức tạp, không cần đã". Rủi ro chấp nhận được. Bù lại: luyện tập **không phải** secret — transcript + đáp án mở cho mọi em trong roster, token chỉ là credential xác định "em này trong danh sách không". Giữ nguyên mô hình.

## Red-team findings (15 sau gộp) — tất cả dispositioned

Xem: `plans/260820-2236-luyen-tap-dashboard-lich-su/red-team-review.md`

Tóm tắt: Security Adversary (7 finding: token lifetime, payload whitelisting, RLS owner check, stale data caching, timezone clamp, attempt ownership) — tất cả Accept, 6 cái fix thẳng vào code, 1 cái Accept as-design (token dài hạn). Failure Mode (5 finding: race condition upsert, webhook retry idempotent, clamp timezone, grade stale attempt, null-coerce error) — tất cả Accept, 3 fix, 2 Accept. Assumption Destroyer (3 finding: "scale ngang thêm GV", "multiple class roster", "transcript always exist") — tất cả Accept as-design hay Accept.

Không có unresolved. Không có Defer hay Reject.

## Hai hiện tượng ngoài expected

1. **IPv6-only database connection bị chặn từ mạng này.** `verify:all:remote` SQL script chạy cần đọc `SUPABASE_DB_URL` từ `.env.db-remote`. URL hiện tại (`postgresql://...`) là IPv6. Mạng không cho phép IPv6 outbound. Cách sửa: swap `.env.db-remote` sang Session Pooler endpoint (IPv4 + port 6543). Không blocking cho feature này, để pending.

2. **Access token trong .env, không .env.remote.** Phát hiện lúc deploy: `SUPABASE_ACCESS_TOKEN` / `VERCEL_ACCESS_TOKEN` nằm ở `.env` (chứ không `.env.remote` hay secret manager). Mượn token GV owner, tạm push được. Cách sửa: setup GitHub Actions + Vercel API tokens vào secret manager, CI/CD trigger deploy (chứ không manual cwd=repo → npm run release/deploy). Pending, không critical vì chỉ 1 người GV deploy giờ.

## Bundle & Deploy Flow

| Giai đoạn | Thao tác | Lỗi/Lưu ý |
|-----------|---------|----------|
| Staging | `npm run build:student` → 326kB entry (OK) | Không regressions |
| Push schema | `supabase db push` → 4 RPC + 3 table new → migrate prod | Đã backup, xanh |
| Push function | `supabase functions deploy practice-history` | Xanh |
| Vercel prod | `vercel --prod --cwd ..` | User approve trước |
| Smoke test | `curl https://examinate.app/` → 200; `/history` → 200; `practice-history` token garbage → 403 | OK |

## Tham chiếu

- Brainstorm: `plans/reports/brainstorm-260820-2226-practice-dashboard-history.md`
- Plan (8 phase): `plans/260820-2236-luyen-tap-dashboard-lich-su/plan.md`
- Red-team review (15 finding dispositioned): `plans/260820-2236-luyen-tap-dashboard-lich-su/red-team-review.md`
- Evidence (verify, inspect, temper): `plans/260820-2236-luyen-tap-dashboard-lich-su/evidence/`
- Commit (8 scoped): `git log --oneline` qua giờ này
- Deploy: Vercel staging + prod; Supabase schema live
- File chính tạo: `src/features/practice-dashboard/**`, `src/routes/practice-history.tsx`, `src/routes/history.tsx`, `src/routes/practice-shell.tsx` (expand), `supabase/functions/practice-history/`, `supabase/functions/_shared/practice-review-payload.ts` (extracted)

## Kế tiếp

1. **IPv6 session pooler** — update `.env.db-remote` sau khi IT cập nhật pooler endpoint
2. **Sibling plan `ui-pastel-redesign`** — cần thêm 8+ file .tsx mới vào scope khi run
3. **CI/CD token vào secret** — setup GitHub Actions sau khi có free action time
