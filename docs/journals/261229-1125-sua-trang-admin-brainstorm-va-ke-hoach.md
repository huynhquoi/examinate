# Sửa trang admin: brainstorm và kế hoạch

Ngày 2026-12-29. Chưa viết code.

## Đã làm

- Đối chiếu file ý kiến UI/UX với code thật, chốt thiết kế: [brainstorm](../../plans/reports/brainstorm-261229-1125-sua-trang-admin.md).
- Lập kế hoạch 4 đợt, 10 phase: [plan.md](../../plans/261229-1125-sua-trang-admin/plan.md).

## Quyết định đáng nhớ

- Sửa tại chỗ, mỗi đợt một lần deploy. RPC cũ xoá ở đợt sau để giao diện cũ không gãy giữa lúc deploy.
- Giao sổ từ theo số từ mới, không giao nguyên sổ hàng nghìn từ.
- Trạng thái hoàn thành bài giao luôn tính lại, không lưu.
- Không cho sửa headword: tiến độ học viên nối theo chữ.

## Phát hiện khi đọc code

- `admin_list_users()` đọc từ `auth.users`, nên học viên chưa có tài khoản không hiện.
- Trang nhập đề báo đề mới "CHƯA mở", thực tế đề hiện ngay.
- Câu bỏ qua không có hàng trong `practice_answers`; muốn đếm phải suy từ phạm vi của lượt.
- Câu hay sai đang xếp theo số lần sai, nên câu nhiều người làm luôn đứng đầu.

## Tiếp theo

Bắt đầu đợt 1. Sổ ghi chú giáo viên và sổ từ dùng chung cần lên prod trước hoặc cùng đợt 1.
