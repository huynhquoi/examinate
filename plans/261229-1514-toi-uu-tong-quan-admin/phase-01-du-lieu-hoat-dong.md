# Phase 1: dữ liệu hoạt động

**Priority:** P2 · **Status:** Xong (chưa deploy) · Liên quan: [plan](./plan.md), `supabase/migrations/20270103090000_exam_review_and_word_edit.sql` (thân `admin_overview` hiện tại), `20270104090000_class_practice_stats.sql`

## Yêu cầu

- `admin_overview()` thêm `counts.classesWithStudents`; mọi khoá cũ giữ nguyên (frontend cũ và rollback vẫn chạy).
- RPC mới `admin_learning_activity(p_class_id uuid default null, p_days integer default 7)` trả jsonb:
  - `days[]`: đủ mọi ngày kể cả ngày 0: `{day, exam, study, dictation, vocab}` theo `Asia/Saigon`, gồm hôm nay.
  - `recent[]`: tối đa 20 bài mới nhất, cùng dạng `recent` cũ cộng `parts`; chỉ lọc lớp.
- `p_days` chỉ nhận 7 hoặc 30, khác thì lỗi `22023`.
- Số bài đã nộp và năng lực theo Part dùng lại `practice_stats_overview` để khớp với trang `/admin/practice`.

## Thiết kế

- `plpgsql stable security definer`, `search_path = ''`, câu đầu là `is_admin()` → `42501`. Revoke `public, anon, authenticated, service_role`, grant `authenticated`.
- Bỏ lượt GV/admin bằng `is_staff_student`. Lọc theo mốc `timestamptz` (đầu ngày theo giờ Việt Nam) trước, đổi sang ngày sau, để dùng được index.
- Nguồn: `practice_attempts.submitted_at`; `study_checks` (đếm phiên khác nhau mỗi ngày); `dictation_attempts.submitted_at`; `vocab_review_events` (đếm học viên khác nhau mỗi ngày).
- Không trả nội dung đề (NEVER #2).

## File

- Tạo: `supabase/migrations/20270106090000_admin_learning_activity.sql`, `supabase/tests/admin-learning-activity.sql`
- Sửa: `supabase/tests/schema-invariants.sql`, `scripts/verify-role-matrix.ts`, `package.json` (nối test mới vào `verify:all`), `CLAUDE.md` §4, `docs/deployment.md`

## Todo

- [x] Migration, áp lên DB local bằng `migration up` (không reset)
- [x] Test: biên ngày 23:59 / 00:00 giờ Việt Nam, ngày trống, lọc lớp, bỏ lượt GV, 3 đáp án của một phiên tính 1, 30 thẻ của một em tính 1, thứ tự và trần 20
- [x] Test quyền: teacher, student, admin bị khoá, anon đều bị từ chối
- [x] Đo thời gian với dữ liệu lớn trong transaction rồi rollback; chỉ thêm index nếu số đo cần (96,7 / 215,6 / 199,6 ms, dưới 300 ms, không cần index)

## Rủi ro

Viết lại thân `admin_overview` làm rơi khoá cũ → test khoá cũ hiện có phải giữ nguyên và pass.
