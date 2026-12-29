# Phase 9: Đợt 4, dữ liệu giao bài

## Context Links
- [plan.md](./plan.md) · [phase 7](./phase-07-dot-3-du-lieu-thong-ke.md) (`can_manage_class`)
- `supabase/functions/student-home/`, `delete-exam/`, `vocab-books/manage-action.ts`, `scripts/delete-exam.ts`, `supabase/functions/vocab/review-outcome.ts`

## Overview
- Ưu tiên: P2 · Trạng thái: Pending
- Bảng `assignments`, RPC giao và theo dõi, chặn xoá, dữ liệu cho trang chủ học viên.

## Key Insights
- Giáo viên không đọc được bảng `exams` hay `vocab_books`: cần RPC trả danh sách chọn.
- "Học lần đầu" = `min(reviewed_at)` của thẻ trong `vocab_review_events`. Ghi event lỗi chỉ bị log, nên có thể đếm thiếu một từ tới lần ôn sau.
- Xoá lớp chỉ được khi lớp trống, nên bài giao có thể xoá theo lớp.

## Requirements
- Admin giao cho mọi lớp, giáo viên chỉ lớp mình. Không giao được đề/sổ đang ẩn.
- Chỉ sửa được hạn. Hạn lúc tạo phải ở tương lai; lúc sửa phải sau lúc giao.
- Không lưu trạng thái hoàn thành.

## Architecture
```
assignments
  id, class_id → classes (cascade), kind: exam | vocab_book
  exam_id → exams (restrict), parts integer[]     -- NULL = cả đề; 1-7, sắp, bỏ trùng
  book_id → vocab_books (restrict), new_words     -- > 0
  due_at, assigned_by → auth.users (set null), created_at
  CHECK: kind khớp đúng cặp cột, cặp kia NULL
  index (class_id, created_at desc), (exam_id), (book_id)
```
- RLS bật, không grant gì cho `anon`/`authenticated`; mọi thao tác qua RPC `security definer`, kiểm `can_manage_class` trong hàm:
  `assignment_options()` (đề/sổ đang hiện: id, tên, số từ), `assignment_create`, `assignment_set_due`, `assignment_delete`, `assignment_list(p_class_id)` (null = mọi lớp, chỉ admin), `assignment_progress(p_assignment_id)`.
- MỘT hàm nội bộ `assignment_completed_at(assignment, student)` cho cả phía giáo viên và học viên:
  - Đề: `min(submitted_at)` của lượt `practice_attempts` cùng đề, nộp từ lúc giao, `scope = 'full'` hoặc `parts @> assignment.parts`. Giao cả đề thì chỉ `full`.
  - Sổ: lấy thẻ khớp `word_key`, `reps > 0`. Thời điểm của từ mới thứ N có lần học đầu từ lúc giao. Nếu chưa đủ N mà mọi từ trong sổ đã học: `greatest(created_at, lần học đầu muộn nhất)`.
- Trạng thái: `done` (≤ hạn), `late` (> hạn), `hidden` (chưa xong và đề/sổ ẩn), `overdue` (chưa xong, quá hạn), `pending`. Giao diện hiện `overdue` là "Chưa làm · quá hạn".
- `student_assignments(p_student_id)`: chỉ `service_role`; bài của lớp hiện tại, BỎ đề/sổ ẩn, gồm bài chưa xong và bài xong trong 7 ngày; kèm số từ đã học/N.
- `student-home` gọi hàm này trong `Promise.all`, `studentId` từ JWT, trả thêm `assignments`. Không trả nội dung đề.
- `delete-exam` và xoá sổ: còn bài giao → 409 `has_assignments` kèm tên lớp. FK `restrict` là lưới cuối nếu có người giao đúng lúc xoá.
- Migration xoá `practice_dashboard_overview`, `practice_top_wrong_questions` nếu không còn nơi gọi.

## Related Code Files
- Tạo: `supabase/migrations/20270105090000_assignments.sql`, `supabase/tests/assignments.sql`, `supabase/functions/student-home/home-assignments.ts`, `scripts/verify-assignments.ts`
- Sửa: `student-home/index.ts`, `delete-exam/*`, `vocab-books/manage-action.ts`, `scripts/delete-exam.ts`, `scripts/verify-{delete-exam,vocab-books-fn,role-matrix,rls}.ts`, `supabase/tests/{schema-invariants,practice-dashboard-stats}.sql`, `package.json`
- Xoá: test của RPC cũ, cùng lúc với RPC

## Implementation Steps
1. Bảng, CHECK, RLS, index; thêm vào `verify:lockdown`.
2. Hàm tính hoàn thành và test từng trường hợp: nộp trước lúc giao; hai lượt rời không cộng phủ Part; lượt rộng hơn thì tính; full phủ mọi Part; Luyện tập không tính; đúng hạn, trễ một giây.
3. Test sổ từ: đủ N; đã học từ trước không tính; sổ còn ít hơn N từ chưa học; từ học ở sổ khác vẫn tính theo chữ.
4. Test chuyển lớp: em mới vào thấy bài, em rời lớp không còn trong danh sách.
5. RPC quản lý và test quyền giáo viên A/B, học viên, tài khoản vô hiệu.
6. `student-home` và hai chỗ chặn xoá.
7. `verify:assignments` đi trọn luồng qua HTTP bằng tài khoản thật trên local.

## Todo List
- [ ] Bảng và RLS
- [ ] Hàm hoàn thành và test
- [ ] RPC quản lý
- [ ] `student-home`, chặn xoá
- [ ] Verify script

## Success Criteria
- `test:assignments`, `verify:assignments`, `verify:role-matrix`, `verify:delete-exam`, `verify:vocab-books-fn` xanh.
- Giáo viên B gọi mọi RPC với lớp hoặc bài giao của A đều nhận 42501.

## Risk Assessment
- Nhập lại sổ bớt từ có thể làm số đã học giảm: chấp nhận, ghi trong tài liệu.
- `assignment_progress` gọi hàm theo từng em: lớp vài chục em là ổn; đo trên local với lớp 50 em.

## Security Considerations
- Bài giao không mở thêm quyền xem đề: `is_disabled` vẫn là cổng duy nhất, `practice-*` không đọc bảng này.
- `studentId` không bao giờ lấy từ body. RPC từ chối giống nhau cho id không tồn tại và id của lớp khác.

## Next Steps
- Phase 10.
