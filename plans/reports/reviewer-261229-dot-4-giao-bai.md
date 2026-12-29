# Review đợt 4: giao đề / sổ từ có hạn cho lớp

Phạm vi: working tree so với HEAD + file mới của đợt 4. Critical: 0. Điểm: 8/10. Kết luận: REWORK (sửa nhỏ + bổ sung bằng chứng).

## Cảnh báo (warning)

1. `supabase/migrations/20270105090000_assignments.sql:33-78`: bài sổ từ đã "Đã xong" có thể quay lại "chưa xong / quá hạn".
   - Kịch bản: học viên học đủ N từ, sau đó xoá một thẻ (thẻ không thuộc nguồn `book`, `vocab/delete-action.ts` cho xoá). Thẻ mất, từ không còn "đã học", `completed_at` về NULL; giáo viên thấy trạng thái lùi, bài hiện lại ở trang chủ.
   - Đã chứng minh bằng probe SQL (rollback): trước khi xoá `completed -10s, words 1`; sau khi xoá `NULL, 0`.
   - Hệ quả kèm theo (suy từ code, không probe riêng): xoá thẻ cũ rồi học lại thì từ đó được tính là "từ mới" (`card_id` trong nhật ký ôn thành NULL), lệch AC3.
   - Là hệ quả của quyết định "không lưu trạng thái". Chấp nhận thì ghi vào CLAUDE.md §4; không chấp nhận thì "lần học đầu" phải gắn theo chữ, không theo thẻ.

## Gợi ý (suggestion)

2. `docs/deployment.md:634`: ghi `verify:all:remote` gồm `verify:assignments`. Sai: `package.json:61` chỉ có `test:assignments:remote`. Người deploy tưởng đã kiểm HTTP trên prod. Sửa câu chú thích.
3. `supabase/functions/delete-exam/index.ts:85-118`: giao bài xen giữa bước kiểm `rejectIfAssigned` và lệnh xoá thì media bị xoá, rồi FK chặn xoá đề: đề còn, media mất. Cửa sổ rất hẹp (một admin + giáo viên giao đúng lúc); mẫu này đã có với lượt luyện tập. `vocab-books` bắt 23503, không có media nên không sao.
4. `student_assignments` (migration dòng 305-325): bài không bao giờ hoàn thành hiện mãi ở trang chủ, không giới hạn số dòng; mỗi bài sổ từ tính lại trên toàn bộ nhật ký ôn của em. Đúng theo plan; theo dõi khi lớp tích nhiều bài cũ.

## Đã chạy

- `supabase/tests/assignments.sql` trên DB local (rollback) kèm probe: 86/86 đạt (quyền, kết quả, trạng thái, ràng buộc, chuyển lớp, ẩn, FK).
- `tsx scripts/verify-student-bundle.ts` trên `dist` build 14:58, mới hơn mọi file trong `src`: đạt; `assignment_list` chỉ nằm trong chunk staff.

## Chỉ đọc code

- Edge Function `student-home`, `delete-exam`, `vocab-books`, `assigned-classes`: `studentId` suy từ JWT, lỗi RPC trả `null` không làm hỏng trang chủ, kiểm giao bài fail-closed.
- UI `/admin/assignments`, tab Bài giao, mục bài giao ở trang chủ, link sang đề / Part / sổ.
- Script `verify-*`, `package.json`, diff CLAUDE.md và deployment.md.
- Không thấy tên thật, URL prod, project ref, secret hay đường dẫn home trong phần thay đổi (tài khoản seed local có sẵn từ trước).

## Chưa chứng minh

- Thao tác trên trình duyệt cho AC6, AC7 (tạo, sửa hạn, xem tiến độ, xoá, bấm link).
- Lớp HTTP (`verify:assignments`, 409 của `delete-exam` / `vocab-books`, `verify:rls`, `verify:role-matrix`): không chạy, agent khác đang chạy bộ test.

## Câu hỏi còn mở

- Bài đã xong có được phép lùi trạng thái khi học viên xoá thẻ không?

## Duyệt lại (2026-12-29)

Kết luận: **SEALED**, 9/10, critical 0. Thay cho REWORK ở trên.

Đã tự chạy lại trên local:
- Luồng trình duyệt thật (script tạm, không nằm trong repo): mọi bước PASS, chỉ có 404 favicon và 409 chủ đích.
- Thử nhánh lỗi bằng client giả: trang chủ trả `null`, chặn xoá trả 500 "Chưa xoá gì".
- `test:assignments` 86, `verify:assignments` 34, `verify:delete-exam` 40, `verify:vocab-books-fn` 96, `verify:student-bundle` 21, đều exit 0.
- DB sau khi chạy: 0 bài giao, 0 tài khoản `b4-`.

Các điểm cũ:
- Gợi ý 2 (dòng chú thích deploy): đã sửa đúng, khớp `package.json`.
- AC5, AC6, AC7 (thiếu bằng chứng HTTP/trình duyệt): đã đóng.

Giới hạn của bằng chứng (không chặn):
- Script chỉ kiểm link không ra trang lỗi; đích đúng đề/sổ được xác nhận bằng cách xem ảnh chụp.
- Ở `/admin/assignments` chỉ bấm danh sách, tạo, lọc. Đổi hạn, tiến độ, xoá dùng chung component với tab lớp (đọc code).
- Xoá đề đang giao chưa bấm trên trình duyệt: 409 kiểm qua HTTP, hiển thị thông báo kiểm bằng đọc code.
- Script trình duyệt không được commit nên repo không có e2e cho UI này.

Còn mở (không chặn):
- Cảnh báo 1: xoá thẻ làm bài sổ từ đã xong quay lại chưa xong. Mới ghi ở `docs/deployment.md`, chưa ghi ở CLAUDE.md §4; hệ quả "xoá rồi học lại tính là từ mới" chưa ghi ở đâu. Chủ dự án nên xác nhận chấp nhận.
- Gợi ý 3, 4 giữ nguyên.
