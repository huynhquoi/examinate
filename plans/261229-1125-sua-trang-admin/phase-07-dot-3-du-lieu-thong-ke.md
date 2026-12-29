# Phase 7: Đợt 3, dữ liệu thống kê theo lớp

## Context Links
- [plan.md](./plan.md) · `supabase/migrations/20261228090000_classes.sql` (`class_progress`, `practice_dashboard_overview`, `practice_top_wrong_questions`), `supabase/tests/practice-dashboard-stats.sql`

## Overview
- Ưu tiên: P2 · Trạng thái: Pending
- RPC thống kê lọc theo thời gian, lớp, Part; giáo viên dùng được cho lớp mình.

## Key Insights
- RPC hiện tại xếp theo số lần sai và chỉ admin sở hữu đề mới xem được.
- `practice_submit` chỉ ghi câu đã trả lời: **câu bỏ qua không có hàng**. Bỏ qua = lượt có phạm vi chứa câu đó trừ số hàng trả lời.
- `practice_attempts` chỉ có index theo học viên.

## Requirements
- `class_list_stats()`: mỗi lớp gọi được: sĩ số, số em hoạt động và số lượt nộp 7 ngày.
- `practice_stats_overview(p_class_id, p_since)`: theo đề: số lượt, số em, điểm trung bình full test; và tỷ lệ đúng theo Part.
- `practice_wrong_rate(p_class_id, p_since, p_part, p_exam_id, p_min_answered, p_limit)`: đề, số câu, Part, đã trả lời, sai, bỏ qua; xếp theo tỷ lệ sai giảm dần.
- `practice_question_choices(p_exam_id, p_question_no, p_class_id, p_since)`: số người chọn A/B/C/D, bỏ qua, đúng.

## Architecture
- `can_manage_class(p_class_id)`: admin, hoặc giáo viên chủ lớp; qua `app_role()`/`is_admin()` nên tài khoản vô hiệu bị chặn. Đợt 4 dùng lại. Không đụng `class_progress` đang chạy đúng.
- `p_class_id null` = mọi học viên, chỉ admin. Có lớp → `can_manage_class`. Sai quyền raise 42501.
- Admin giữ điều kiện sở hữu đề như RPC cũ. Giáo viên xem theo lớp, không cần sở hữu đề.
- Chỉ lượt đã nộp, học viên hiện thuộc lớp, bỏ hàng `is_staff_student`.
- Tỷ lệ sai = sai / đã trả lời. `p_min_answered` mặc định 10, kẹp 1–1000. `p_limit` kẹp 1–100. Bằng tỷ lệ thì câu nhiều lượt hơn đứng trước.
- Bỏ qua tính cho `scope = 'full'` hoặc `q.part = any(parts)`.
- Index một phần: `practice_attempts (submitted_at) where submitted_at is not null`.

## Related Code Files
- Tạo: `supabase/migrations/20270104090000_class_practice_stats.sql`, `supabase/tests/class-practice-stats.sql`
- Sửa: `supabase/tests/schema-invariants.sql`, `scripts/verify-role-matrix.ts`, `package.json`
- Xoá: không. RPC dashboard cũ xoá ở migration đợt 4

## Implementation Steps
1. Viết hàm quyền và 4 RPC, revoke/grant như các RPC trước.
2. Test số liệu: câu 9/10 sai đứng trên câu 20/100 sai; câu dưới ngưỡng bị loại; bỏ qua đúng ở lượt full và lượt theo Part; Part 2 không có lựa chọn D; lượt chưa nộp, Luyện tập và lượt của giáo viên không được tính.
3. Test quyền: giáo viên A xem lớp B → 42501; giáo viên với lớp null → 42501; học viên và tài khoản vô hiệu → 42501.
4. Chạy `explain analyze` trên local với dữ liệu sinh thử, ghi kết quả vào PR.

## Todo List
- [ ] `can_manage_class`
- [ ] 4 RPC và index
- [ ] Test số liệu và quyền

## Success Criteria
- `test:class-stats`, `test:schema`, `test:classes`, `verify:role-matrix` xanh.

## Risk Assessment
- Số khác trang cũ vì bỏ lượt của giáo viên: ghi trong mục deploy để chủ dự án không tưởng lỗi.
- Truy vấn chậm khi chọn mọi thời gian: xem lại index theo kết quả bước 4, chưa làm bảng tổng hợp.

## Security Considerations
- Chỉ trả vị trí câu và số đếm, không trả nội dung câu hay `correct_answer`. `security definer` với `search_path = ''`.

## Next Steps
- Phase 8.
