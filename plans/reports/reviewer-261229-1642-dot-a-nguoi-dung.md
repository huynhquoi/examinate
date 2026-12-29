# Review đợt A: trang Người dùng (chưa commit, so với main)

**Điểm: 8.5/10.** Không có lỗi critical. 2 major, 6 minor.

## Phạm vi và cách kiểm

- Toàn bộ diff `src supabase scripts package.json CLAUDE.md docs/deployment.md` và các file mới.
- SQL chỉ đọc trên DB local. Không chạy bộ test DB.
- `typecheck`, eslint (`src/features/teacher`, `src/routes/admin`, `verify-table-params.ts`), `verify:table-params`: sạch.
- Trình duyệt headless trên dev server, mọi request Supabase được giả lập (không ghi DB), 320/375/768/1440.

## Critical

Không có.

## Major

### M1. Bảng giữ vị trí cuộn khi sang trang khác. Đã tái hiện

`src/features/teacher/table/data-table.tsx:42-43,57-64`

Từ `md`, khung bảng tự cuộn (`max-h-[70dvh]`). Do `keepPreviousData`, khung không unmount. Cuộn xuống cuối rồi bấm trang 2 thì trang 2 hiện từ cuối bảng: `scrollTop` 540 giữ nguyên ở 1440, 470 ở 768. Người dùng bỏ sót các hàng đầu. Đổi bộ lọc hay sắp xếp đi cùng đường này (suy luận).

Sửa: đặt `scrollTop = 0` cho `[data-slot=table-container]` khi danh sách đang hiện đổi (trang, lọc, sắp xếp), không đặt lại khi chỉ refetch.

### M2. Test SQL sẽ FAIL giả khi DB có hơn 200 người. Suy luận từ code

`supabase/tests/admin-people-status.sql:88-91`

Bốn phép thử "chip = số hàng lọc" so `admin_people_counts()` (không trần) với `count(*)` của `admin_people_list(..., 200, 0)`, mà hàm kẹp `limit` ở 200. Local chỉ có 22 tài khoản nên đang xanh. `test:admin-people:remote` nằm trong chuỗi `&&` của `verify:all:remote`: khi prod hoặc dữ liệu nhân lớn vượt 200 học viên, chuỗi đỏ và các bước sau không chạy.

Sửa: so với `coalesce((select max(total) from public.admin_people_list(..., 1, 0)), 0)`.

## Minor

1. `docs/deployment.md` (mục mới, dòng "Smoke prod"): "tạo một học viên thử, đóng hộp thoại khi mật khẩu còn hiện thì phải hỏi lại" không làm được. `bulk-create` luôn `withPassword: false` (`supabase/functions/manage-users/student-actions.ts:128`), tạo học viên không bao giờ hiện mật khẩu. Sửa thành: dán tên, đóng khi chưa bấm Thêm thì phải hỏi lại. Đã xác nhận bằng code.
2. `src/features/teacher/people/student-create-dialog.tsx:56`: đổi lớp sau khi thêm, thông báo "Đã thêm N học viên" và danh sách lỗi của lớp cũ vẫn hiện dưới lớp mới (dòng lỗi còn lại sẽ gửi vào lớp mới). Xoá `done` khi `classId` đổi. Suy luận.
3. `student-create-dialog.tsx:22-28`: bấm ra ngoài vẫn đóng khi chưa gõ gì hoặc đã thêm xong, và hỏi lại khi còn chữ. Phase 01 ghi "bấm ra ngoài không đóng". Không mất mật khẩu (không có mật khẩu), chỉ lệch kế hoạch. Suy luận.
4. `src/features/teacher/people/people-count-chips.tsx:28,57`: `admin_people_counts` lỗi thì bốn ô chỉ hiện "—", không báo lỗi. Suy luận.
5. `src/features/teacher/table/bulk-action-bar.tsx:7-8`: comment hai dòng, trái CLAUDE.md §11. (Đầu migration cũng nhiều dòng, theo kiểu file cũ.)
6. `people-count-chips.tsx:42` + `table-toolbar.tsx:30-38`: bấm ô số trong 300 ms sau khi gõ, khi `q` còn rỗng, thì chữ đang gõ vẫn được áp sau đó và ô mất `aria-pressed`. Rất hiếm. Suy luận.

## Đã kiểm, ổn

- Quyền: `admin_people()` không grant cho `authenticated`; hai hàm mới `security definer`, `search_path=''`, revoke đủ, ACL trong DB đúng. Lọc `is_admin()` kế thừa từ `admin_people()`, `counts` thêm `having is_admin()`. Không trả nội dung đề.
- Phân loại trạng thái đúng thứ tự. Số ô và `admin_overview()` khớp trên local (19/15/4/3). `id` không trùng theo nhóm vai trò × trạng thái.
- Phân trang ổn định (khoá cuối `coalesce(student_id, user_id)`). Tìm bằng `strpos`, không cần escape LIKE.
- Web cũ với DB mới: `admin_people_page` còn nguyên. Link cũ `?role=no-account` tự đổi sang `?status=` (đã chạy).
- Không tràn ngang: `/admin/users` 375/768/1440, `/admin` 320/375/1440. Thanh đáy nằm trong màn hình.
- Menu tạo mở hộp thoại, focus vào ô Lớp; Esc trả focus về nút "Tạo người dùng", `pointer-events` không bị kẹt.
- Không file code nào quá 200 dòng. Không secret hay tên thật (`@test.local`). Không thấy code chết mới.

## Chưa kiểm

Sáng/tối, trang Đề thi trên trình duyệt (chỉ đọc code), hiệu năng RPC trên dữ liệu lớn, test SQL và `verify:role-matrix` (bộ test đang chạy riêng).

## Câu hỏi còn mở

- `plan.md` và phase 01 còn ghi "Chưa làm", todo chưa tick: cập nhật trước khi commit?

## Duyệt lại sau khi sửa

**Điểm: 9.5/10.** 0 critical, 0 major, 2 minor mới (không chặn).

Cách kiểm: đọc code; Chrome headless trên dev server đang chạy, giả lập mọi request Supabase; chạy bản sao của `admin-people-status.sql` chèn thêm 260 học viên trên DB local (trong transaction, rollback), 37/37 PASS. Không chạy bộ test đầy đủ.

| Mục | Kết luận |
|---|---|
| M1 cuộn khi đổi trang | Đã sửa. 1440 và 768: sang trang, về trang đã cache, sắp xếp, mạng chậm đều về `scrollTop` 0; refetch giữ nguyên (530 → 530). Không thấy lỗi mới |
| M2 test SQL trần 200 | Đã sửa, xanh với hơn 200 học viên |
| 1 smoke "mật khẩu" | Đã sửa, đúng luồng |
| 2 kết quả của lớp cũ | Đã sửa. Đổi lớp thì thông báo mất, dòng lỗi vẫn còn trong ô nhập |
| 4 lỗi ô số | Đã sửa, hiện thông báo lỗi |
| 5 comment hai dòng | Đã sửa |
| 3, 6 (cố ý không đổi) | Đồng ý, không chặn. 3: không mất gì khi đóng. 6: hiếm, ô tìm kiếm và danh sách vẫn khớp nhau |

Icon tổng quan: `tsc` bắt buộc đủ prop `icon`, không lỗi.

### Minor mới
- N1. `docs/deployment.md`, smoke prod: "số hàng của bảng bằng số trên ô" không kiểm được khi số > 20 (phân trang, không hiện tổng). Sửa: "số trang khớp số trên ô (20 người/trang); số ≤ 20 thì đếm hàng".
- N2. `overview-counts.tsx`: bỏ `max-sm:hidden` làm nhãn ở 320px xuống mỗi chữ một dòng ("Bài / thi / đã / nộp"), lấn vào khoảng gap 1–4px. Trang không tràn ngang. Chỉ là thẩm mỹ.

### Gợi ý
- `admin-people-status.sql` lọc fixture bằng chuỗi con `aps`; trên prod, một email thật chứa `aps` sẽ làm `total = 10` đỏ giả. Đổi sang tiền tố khó trùng nếu muốn chắc (suy luận).
- Ở `/admin` 320px, chữ nút "Nhập từ vựng", "Tạo giáo viên" tràn khỏi nút; lần sửa này không đổi phần đó.
