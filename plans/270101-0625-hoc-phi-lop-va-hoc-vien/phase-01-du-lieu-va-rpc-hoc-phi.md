# Đợt 1: bảng, công thức, RPC

## Context Links

- [plan.md](plan.md) · [thiết kế](../reports/brainstorm-270101-0625-hoc-phi-lop-va-hoc-vien.md)
- Mẫu: `supabase/migrations/20270117090000_class_attendance.sql`, `20270116120000_*` (RPC nhiều lớp), `supabase/tests/class-dates-entry-scores.sql`

## Overview

Ưu tiên P2. Code xong, test và review xong (SEALED 9/10). Đang chờ merge (PR), chưa deploy. Một migration, chưa có giao diện.

## Key Insights

- `students.class_id` chỉ giữ lớp hiện tại, nên khoản đóng phải tự lưu `class_id`.
- `manage-users` xoá hẳn hàng `students`. `student_id` ở sổ thu KHÔNG đặt khoá ngoại: xoá học viên thì khoản thu còn nguyên và vẫn tính được số ròng của em đó. RPC tự kiểm học viên lúc ghi.
- Mọi thao tác ghi khoá hàng `classes` bằng `for update`, nên hai lần hoàn cùng lúc ở một lớp phải chạy lần lượt.
- PostgREST cắt ở 1000 dòng, nên RPC đọc trả `jsonb`.

## Requirements

- Đặt mức lớp, mức riêng, ghi đóng, ghi hoàn, huỷ; đọc số liệu một lớp và nhiều lớp.
- Gửi lại cùng một yêu cầu không ghi thêm dòng.
- Số ròng của một em ở một lớp không bao giờ âm.
- Lớp đã kết thúc vẫn dùng được mọi RPC.

## Architecture

**Dữ liệu**

| Chỗ | Cột |
|---|---|
| `classes.tuition_fee` | `integer` NULL, CHECK 0–1.000.000.000. Không grant ghi cho client |
| `class_tuition_overrides` | PK `id`, unique `(class_id, student_id)` (không để cặp này làm PK, PostgREST sẽ báo lỗi `students(count)`), cả hai FK cascade; `amount` 0–1.000.000.000; `reason` 1–300 ký tự; `set_by` (set null); `updated_at` |
| `tuition_entries` | `id`; `request_id uuid unique not null`; `class_id` FK **restrict**; `student_id uuid not null` (không FK); `student_name`; `kind` payment \| refund; `amount` 1–1.000.000.000; `paid_on date`; `method` cash \| transfer; `note` ≤ 300, NULL được; `recorded_by` (set null), `recorded_at`; `voided_at`, `voided_by` (set null), `void_reason` |

CHECK: `voided_at` và `void_reason` cùng NULL hoặc cùng có. `voided_by` không nằm trong CHECK vì tài khoản có thể bị xoá. Index `(class_id, student_id)` và `(class_id, paid_on)` với dòng chưa huỷ. RLS deny-all cho cả hai bảng, `revoke all` như các bảng deny-all khác.

**Công thức (nội bộ, không role client nào gọi được)**

`tuition_student_rows(p_class_ids uuid[])` trả một dòng mỗi (lớp, em), gồm em đang ở lớp và em chỉ còn khoản ghi:

```
due         = override ?? class fee          (NULL = chưa đặt; em đã rời lớp: NULL)
net         = sum(payment) − sum(refund), bỏ dòng đã huỷ
outstanding = is_member ? greatest(0, coalesce(due, 0) − net) : 0
overpaid    = is_member ? greatest(0, net − coalesce(due, 0)) : 0
left_net    = is_member ? 0 : net
```

`tuition_class_totals(p_class_ids uuid[])` (nội bộ) cộng từ hàm trên: `due, collected, outstanding, overpaid, left_net, member_count, debtor_count, unset_count`. `unset_count` = số em đang học chưa có mức nào.

**RPC cho `authenticated`**

| RPC | Việc |
|---|---|
| `class_tuition_fee_set(class, fee)` | NULL = bỏ mức |
| `tuition_override_set(class, student, amount, reason)` | `amount` NULL = bỏ mức riêng. Em phải đang ở lớp |
| `tuition_entry_add(request_id, class, student, kind, amount, paid_on, method, note)` | Trả id dòng |
| `tuition_entry_void(entry, reason)` | Đã huỷ rồi → `entry_already_voided` |
| `class_tuition(class)` | Mức lớp, tổng, từng em |
| `class_tuition_entries(class, student)` | Lịch sử, gồm dòng đã huỷ; `student` NULL = cả lớp |
| `tuition_overview(teacher)` | Tổng chung, từng lớp, danh sách còn nợ |
| `tuition_monthly(from, to, teacher)` | Thực thu mỗi tháng theo `paid_on`, đủ cả tháng 0 đồng, tối đa 24 tháng |

**Quyền**

- RPC một lớp: `app_role()` là admin/teacher, `can_manage_class()`, và lớp có thật. Sai bất kỳ điều nào → cùng một lỗi `42501` `class not found or not yours`.
- `tuition_entry_void` tìm lớp từ khoản ghi. Khoản không tồn tại cũng trả đúng lỗi trên.
- Hai RPC nhiều lớp: kiểm `app_role()`, rồi lọc từng lớp bằng `can_manage_class(c.id)`. `teacher` chỉ thu hẹp thêm, không mở rộng.

**Mã lỗi `22023`:** `fee_invalid`, `amount_invalid`, `reason_required`, `reason_too_long`, `kind_invalid`, `method_invalid`, `date_invalid`, `note_too_long`, `student_not_in_class`, `refund_exceeds_paid`, `void_makes_negative`, `entry_already_voided`, `request_conflict`, `range_invalid`.

**`tuition_entry_add` theo thứ tự:** kiểm quyền → khoá lớp → tìm `request_id` → kiểm dữ liệu → kiểm học viên → kiểm số ròng → ghi. Đã có `request_id` với cùng nội dung và cùng người ghi thì trả id cũ; khác thì báo `request_conflict`. Hai lớp khác nhau dùng cùng `request_id` cùng lúc thì ràng buộc unique chặn, đổi lỗi `23505` thành `request_conflict`.

**Học viên hợp lệ:** đóng = em đang ở lớp hoặc đã có khoản ghi ở lớp đó (kể cả đã huỷ). Hoàn = số ròng hiện tại ≥ số tiền hoàn. Tên lấy từ `students`; em đã bị xoá thì lấy tên ở khoản ghi gần nhất.

## Related Code Files

- Tạo: `supabase/migrations/20270119090000_class_tuition.sql`, `supabase/tests/class-tuition.sql`
- Sửa: `supabase/tests/schema-invariants.sql`, `scripts/verify-role-matrix.ts`, `package.json` (`test:class-tuition`, `test:class-tuition:remote`, thêm vào `verify:all` và `verify:all:remote`), kiểu DB sinh tự động nếu repo có

## Implementation Steps

1. Kiểm grant hiện tại trên `classes`: client chỉ được ghi `name`. Cột mới không được lọt vào grant ghi.
2. Viết test SQL trước theo danh sách ở Success Criteria, chạy cho đỏ.
3. Viết migration: cột và bảng → hàm nội bộ → RPC ghi → RPC đọc → revoke/grant.
4. `npx supabase migration up --local`. KHÔNG `db:reset` khi chưa hỏi.
5. Thêm bảng, RPC và hàm nội bộ vào `schema-invariants.sql` và `verify-role-matrix.ts`.
6. Chạy `test:class-tuition`, `test:schema`, role matrix.

## Todo List

- [ ] Test SQL đỏ (chưa có bằng chứng chạy đỏ trước khi viết migration)
- [x] Migration (`supabase/migrations/20270119090000_class_tuition.sql`)
- [x] Test xanh, gồm test hai phiên cùng lúc (`test:class-tuition` 146/146; hai phiên nằm ở `verify:tuition-concurrency`, không nằm trong `class-tuition.sql`)
- [x] Schema invariants, role matrix, script trong `package.json`

## Success Criteria

- Đổi mức lớp không đụng mức riêng; mức 0 khác mức NULL.
- Chuyển lớp: `collected` lớp cũ không đổi, `outstanding` của em ở lớp cũ là 0, lớp mới tính theo mức của lớp mới.
- Đẳng thức trong `plan.md` đúng với dữ liệu có đủ: em rời lớp, đóng thừa, hoàn, dòng đã huỷ, lớp chưa đặt mức.
- Hoàn vượt số ròng và huỷ làm âm đều bị từ chối. Hai lần hoàn cùng lúc ở hai kết nối: chỉ một lần thành công.
- Gửi lại cùng `request_id` chỉ có một dòng.
- Xoá lớp có khoản ghi → `23503`. Xoá học viên → khoản ghi, tên và tổng còn nguyên.
- Tháng tính theo `paid_on`, kể cả khoản ghi muộn.
- Giáo viên lớp khác, học viên, tài khoản bị tắt và `anon` bị từ chối ở mọi RPC. Hàm nội bộ và hai bảng không gọi hay đọc trực tiếp được.
- `tuition_overview` bằng tổng `class_tuition` của từng lớp.

## Risk Assessment

| Rủi ro | Cách xử lý |
|---|---|
| Mỗi RPC tính một kiểu | Chỉ hai hàm nội bộ được chứa công thức |
| `student_id` không có FK nên có thể ghi id lạ | Chỉ RPC ghi được, và RPC kiểm học viên |
| Tổng tràn `integer` | `sum()` trên `integer` trả `bigint`; trả về dạng số JSON |

## Security Considerations

- `security definer`, `set search_path = ''`, revoke rồi mới grant.
- Kiểm quyền trước khi kiểm dữ liệu, để mã lỗi không lộ lớp hay khoản ghi của người khác.
- Thông báo lỗi không chứa tên học viên hay số tiền.

## Next Steps

Đợt 2 dùng `class_tuition`, `class_tuition_entries` và bốn RPC ghi.
