# Kiểm thử Đợt A: trang Người dùng

Nhánh: feat/nguoi-dung-chi-tiet-hoc-vien (chưa commit). Chỉ chạy local, không chạy lệnh :remote.

## Tóm tắt

**Status:** DONE_WITH_CONCERNS

Lần đầu: typecheck, eslint trên people-table và verify:student-bundle đều đỏ do `listKey` không khai báo. Sau khi sửa (dòng 49 đã destructure): cả ba xanh. SQL xanh, scale 500 học viên khớp.

## Kết quả chạy

| Lệnh | Lần 1 | Lần cuối | Ghi chú |
|---|---|---|---|
| `npm run typecheck` | 2 (1 lỗi TS18004) | 0 | `people-table.tsx(96,23)` đã hết |
| `npx eslint` (22 file src/scripts đã đổi) | 0 | 0 | sạch |
| `npx eslint people-table.tsx` | — | 0 | |
| `npm run test:admin-people` (2 lần) | 0 / 0 | 0 | 30/30 PASS, ~1,7s, không lệch |
| `npm run test:schema` | 0 | 0 | 37/37 PASS |
| `npm run verify:table-params` | 0 | 0 | PASS |
| `npm run verify:role-matrix` | 0 | 0 | PASS |
| `npm run verify:breadcrumbs` | 0 | 0 | PASS |
| `npm run verify:student-bundle` (build + kiểm bundle) | 2 | 0 | TanStack Query không vào bundle học sinh |

## Lỗi đã sửa trong lượt này

**`src/features/teacher/people/people-table.tsx`: `listKey` có trong Props nhưng không destructure**

- Lần 1: `stickyHeader={{ listKey }}` ném TS18004. `tsc -b` đỏ, `npm run build` và `verify:all` đỏ. Khi chạy trình duyệt, biến không định nghĩa nên trang Người dùng có thể ném ReferenceError (suy từ code, chưa mở trình duyệt).
- Hiện tại: `listKey` đã được tách khỏi `...table` ở dòng 49. Đã xác nhận bằng typecheck, eslint, verify:student-bundle.
- Suite 16:43 không bắt được lỗi này vì nó xảy ra sau lần chạy đó.

## Probe scale (begin…rollback, đã xác nhận không còn dữ liệu)

Dựng: 1 admin, 1 GV, 1 lớp, 250 tài khoản (200 có hồ sơ, 50 không hồ sơ), 500 học viên.

| Chip / trạng thái | Số trên chip | Tổng danh sách | Khớp |
|---|---|---|---|
| Học viên (role=student) | 469 | 469 | có |
| Chưa xếp lớp | 215 | 215 | có |
| Chưa có tài khoản | 304 | 304 | có |
| Thiếu hồ sơ (orphan) | 104 | 104 | có |

- Danh sách: limit 200 trả 200 hàng; limit 20 trả 20; trang cuối (offset 480) trả 20, total 578.
- Thời gian (DB local, trung bình 20 lần): `admin_people_list` ~1,1 ms, `admin_people_counts` ~0,7 ms.
- Tổng 578 gồm cả dữ liệu local sẵn có. Không còn fixture sau probe (đếm = 0).

## Đối chiếu test SQL với phase-01

Đã có: từng trạng thái, thứ tự ưu tiên (orphan thắng disabled), role×status cho GV và học viên, quyền (GV, học viên, admin bị khoá, không hồ sơ, anon), số đếm khớp `admin_overview()`, phân trang cơ bản.

Chưa có (đề xuất thêm):
1. Học viên thiếu hồ sơ không lọt vào chip/lọc "Chưa xếp lớp" (migration đúng, test không có dữ liệu này; chỉ xác nhận bằng probe).
2. `p_sort`: `name`, `-name`, `created`, `-created`, giá trị lạ rơi về `name`. Không test.
3. Trang vượt cuối: `count(*) over ()` không trả hàng nên không có total. Cần xác nhận client tự lùi trang.
4. Lọc role=admin/teacher có loại người thiếu hồ sơ (test chỉ role=student).
5. Trần limit 200 (truyền 500 phải ra 200).
6. Tìm kiếm: `_` và `%` là ký tự thường (strpos); tìm chữ có dấu (đ/Đ). Không test.
7. `p_class_id` với lớp của GV khác; lớp + trạng thái (test chỉ kết hợp với no-account).

## Chưa làm

- Kiểm tra trình duyệt (375/768/1440, sáng/tối, bàn phím): ngoài phạm vi lượt này.
- Không chạy `verify:all` đầy đủ.

## Câu hỏi chưa giải quyết

- Trang /admin/users có thực sự crash khi lỗi chưa sửa không? Mới suy từ code, chưa mở trình duyệt.
- Client có xử lý trang vượt cuối (total rỗng) không?
