# Phase 9: Đợt 4, dữ liệu giao bài

## Context Links
- [plan.md](./plan.md) · [phase 7](./phase-07-dot-3-du-lieu-thong-ke.md) (`can_manage_class`)
- `supabase/functions/student-home/`, `delete-exam/`, `vocab-books/manage-action.ts`, `scripts/delete-exam.ts`, `supabase/functions/vocab/review-outcome.ts`
- Bằng chứng: [tester](../reports/tester-261229-dot-4-giao-bai.md) · [reviewer lần 1](../reports/reviewer-261229-dot-4-giao-bai.md)

## Overview
- Ưu tiên: P2 · Trạng thái: Xong (2026-12-29), đã commit trên nhánh `feat/sua-trang-admin-dot-4`, chưa deploy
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
- RLS bật, không policy, revoke mọi grant; mọi thao tác qua RPC `security definer`, kiểm `can_manage_class` trong hàm: `assignment_options()`, `assignment_create`, `assignment_set_due`, `assignment_delete`, `assignment_list(p_class_id, p_state, p_limit, p_offset)` (null = mọi lớp, chỉ admin), `assignment_progress(p_assignment_id)`.
- MỘT hàm nội bộ cho cả phía giáo viên và học viên: `assignment_outcome(assignment, student)` (plan gọi là `assignment_completed_at`; tên đổi, nghĩa giữ nguyên):
  - Đề: `min(submitted_at)` của lượt `practice_attempts` cùng đề, nộp từ lúc giao, `scope = 'full'` hoặc `parts @> assignment.parts`. Giao cả đề thì chỉ `full`.
  - Sổ: lấy thẻ khớp `word_key`, `reps > 0`. Thời điểm của từ mới thứ N có lần học đầu từ lúc giao. Nếu chưa đủ N mà mọi từ trong sổ đã học: `greatest(created_at, lần học đầu muộn nhất)`.
- Trạng thái: `done` (≤ hạn), `late` (> hạn), `hidden` (chưa xong và đề/sổ ẩn), `overdue` (chưa xong, quá hạn), `pending`. Giao diện hiện `overdue` là "Chưa làm · quá hạn".
- `student_assignments(p_student_id)`: chỉ `service_role`; bài của lớp hiện tại, BỎ đề/sổ ẩn, gồm bài chưa xong và bài xong trong 7 ngày; kèm số từ đã học/N.
- `student-home` gọi hàm này trong `Promise.all`, `studentId` từ JWT, trả thêm `assignments`. Không trả nội dung đề.
- `delete-exam` và xoá sổ: còn bài giao → 409 `has_assignments` kèm tên lớp (`_shared/assigned-classes.ts`, fail-closed khi không đọc được). FK `restrict` là lưới cuối nếu có người giao đúng lúc xoá.
- Migration KHÔNG xoá `practice_dashboard_overview`, `practice_top_wrong_questions` (lệch, xem dưới).

## Related Code Files
- Tạo: `supabase/migrations/20270105090000_assignments.sql`, `supabase/tests/assignments.sql`, `supabase/functions/student-home/home-assignments.ts`, `supabase/functions/_shared/assigned-classes.ts`, `scripts/verify-assignments.ts`
- Sửa: `student-home/index.ts`, `delete-exam/index.ts`, `vocab-books/manage-action.ts`, `scripts/delete-exam.ts`, `scripts/verify-{delete-exam,vocab-books-fn,role-matrix,rls,client-key-lockdown}.ts`, `supabase/tests/schema-invariants.sql`, `package.json`
- Xoá: không (RPC cũ chưa drop, xem lệch)

## Implementation Steps
1. Bảng, CHECK, RLS, index; thêm vào `verify:lockdown`.
2. Hàm tính hoàn thành và test từng trường hợp: nộp trước lúc giao; hai lượt rời không cộng phủ Part; lượt rộng hơn thì tính; full phủ mọi Part; Luyện tập không tính; đúng hạn, trễ một giây.
3. Test sổ từ: đủ N; đã học từ trước không tính; sổ còn ít hơn N từ chưa học; từ học ở sổ khác vẫn tính theo chữ.
4. Test chuyển lớp: em mới vào thấy bài, em rời lớp không còn trong danh sách.
5. RPC quản lý và test quyền giáo viên A/B, học viên, tài khoản vô hiệu.
6. `student-home` và hai chỗ chặn xoá.
7. `verify:assignments` đi trọn luồng qua HTTP bằng tài khoản thật trên local.

## Todo List
- [x] Bảng và RLS: migration có bảng, CHECK, index, RLS bật không policy, revoke grant; `verify-client-key-lockdown.ts` có `assignments`.
- [x] Hàm hoàn thành và test: `supabase/tests/assignments.sql` đủ các ca bước 2-4 (`test:assignments` 86 pass).
- [x] RPC quản lý: GV B, học viên, GV bị vô hiệu, anon nhận 42501 (`assignments.sql` dòng 180-199).
- [x] `student-home`, chặn xoá: `student_assignments` gọi từ `student-home`; `rejectIfAssigned` ở `delete-exam` và `vocab-books`, 409 kèm tên lớp.
- [x] Verify script: `verify:assignments` 34 pass (local, HTTP).

## Success Criteria
- [x] `test:assignments` 86, `verify:assignments` 34, `verify:role-matrix` 185, `verify:delete-exam` 40, `verify:vocab-books-fn` 96: exit 0 (tester 2026-12-29, 82/82 bước).
- [x] Giáo viên B gọi mọi RPC với lớp hoặc bài giao của A đều nhận 42501 (`assignments.sql` dòng 180-187).

## Chưa chứng minh
- Giới hạn "giáo viên B" chỉ kiểm qua SQL và verify; không kiểm riêng giao diện.

## Lệch (đã ghi)
- Chưa drop `practice_dashboard_overview`, `practice_top_wrong_questions`, `admin_list_users`, `admin_list_students`. Plan muốn drop hai hàm đầu khi không còn nơi gọi. Cố ý giữ, để rollback frontend về bản cũ vẫn chạy được.
- Tên hàm nội bộ đổi thành `assignment_outcome`.

## Risk Assessment
- Nhập lại sổ bớt từ có thể làm số đã học giảm: chấp nhận, ghi trong tài liệu (`docs/deployment.md`).
- Xoá thẻ học (không thuộc sổ dùng chung) có thể làm bài sổ đã xong lùi về chưa xong. Chấp nhận có chủ đích, CHƯA ghi vào CLAUDE.md §4.
- Cửa sổ hẹp: giao bài đúng lúc xoá đề, media bị xoá rồi FK mới chặn. Mẫu này đã có ở lượt luyện tập; chấp nhận.
- `assignment_progress` gọi hàm theo từng em: lớp vài chục em là ổn; đo local với 50 em, 20 bài giao: tiến độ 76 ms, danh sách 725 ms.

## Security Considerations
- Bài giao không mở thêm quyền xem đề: `is_disabled` vẫn là cổng duy nhất, `practice-*` không đọc bảng này.
- `studentId` không bao giờ lấy từ body. RPC từ chối giống nhau cho id không tồn tại và id của lớp khác.

## Open Questions
- Bài sổ đã xong có được lùi trạng thái khi học viên xoá thẻ? Hiện: có, chấp nhận. Cần xác nhận lại trước deploy.

## Next Steps
- Phase 10.
- Sau review lần 2: thêm 3 phép thử cho sổ đã giao rồi mới ẩn (học viên không thấy, giáo viên thấy nhãn đang ẩn). `test:assignments` 89/89.
