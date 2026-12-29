# Review: trang Tổng quan admin (nhánh `feat/toi-uu-ui-admin`, chưa commit)

**Điểm: 7.5/10. Critical: 0. Important: 2. Minor: 4.**

## Phạm vi và cách kiểm

- Diff so với `main` (CLAUDE.md, docs/deployment.md, package.json, scripts, src, supabase) và các file mới đã nêu.
- Đã chạy: `tsc -b` sạch; eslint 0 lỗi (4 cảnh báo react-refresh); `verify:student-bundle` xanh; `verify:dark-mode-isolation` xanh; `verify:breadcrumbs` **đỏ**.
- Không chạy bộ test DB và không kiểm trên trình duyệt. Phần focus và biểu đồ chỉ soát bằng đọc code.

## Important

### I1. `verify:breadcrumbs` đỏ, chặn `verify:all`
`scripts/verify-breadcrumbs.ts:92` (liên quan `src/routes/admin/admin-breadcrumbs.ts:22`)

Breadcrumb đã đổi thành "Học tập" nhưng phép thử vẫn chờ "Luyện tập": `FAIL /admin/practice → ["Học tập"]`. Trong `verify:all` bước này nối bằng `&&` và đứng sớm, nên mọi bộ test phía sau (gồm `test:admin-activity`) không chạy.

Sửa: đổi `expected` ở dòng 92 thành `['Học tập']`, rồi chạy lại cả `verify:all`.

### I2. Số "Bài thi đã nộp" không khớp trang mà thẻ dẫn tới
`src/routes/admin/overview.tsx:36`, `src/features/teacher/overview/overview-counts.tsx:27,62`, migration dòng `v_first`/`v_since`

Thẻ lấy tổng cột Thi thử của `admin_learning_activity`: ngày theo lịch giờ Việt Nam (từ 00:00 của `hôm nay - 6`), mọi đề. Trang `/admin/practice` dùng `practice_stats_overview`: cửa sổ trượt `now() - 7 * 24h`, và admin chỉ tính đề mình tạo.

Ví dụ: bây giờ 15:00 ngày 29, học viên nộp lúc 20:00 ngày 22. Thẻ ghi 0, bấm vào thẻ thì trang Học tập ghi 1. Khối "Tỷ lệ đúng theo Part" cũng dùng cửa sổ trượt, nên lệch với biểu đồ ngay trên cùng một trang. `phase-01` yêu cầu dùng lại `practice_stats_overview` cho số bài nộp "để khớp", bản làm đã đi khác.

Sửa (chọn một):
- Cho `useStatsOverview` ở Tổng quan và trang Học tập cùng mốc đầu ngày giờ Việt Nam (`scopeArgs` tính `p_since` giống `v_since`). Cách này khớp cả thẻ, biểu đồ và Part.
- Hoặc lấy số trên thẻ từ `stats.data.attempts` như plan, và chấp nhận thẻ khác tổng biểu đồ (phải sửa câu smoke trong docs/deployment.md).

Nếu có hơn một admin hoặc có đề không do admin hiện tại tạo thì còn lệch thêm vì bộ lọc `created_by`.

## Minor

### M1. Ghi chú deploy sai về hậu quả khi deploy Vercel trước
`docs/deployment.md` (mục "Biểu đồ hoạt động ở Tổng quan"), `overview-counts.tsx:40-42`

Docs nói chỉ biểu đồ và Bài nộp gần đây báo lỗi. Thực tế `admin_overview` cũ không có `classesWithStudents`, `format(undefined)` ném TypeError và cả trang Tổng quan sập.

Sửa: `counts.classesWithStudents ?? 0`, hoặc sửa câu trong docs.

### M2. Nạp động biểu đồ không hoãn được recharts
`src/features/teacher/overview/overview-activity.tsx:5`, `overview-activity-chart.tsx:14`

Bản build: chunk `overview-activity-chart` chỉ 1,2 kB, còn `staff-app` import tĩnh chunk `chart` (345 kB) vì `practice-stats-panel.tsx` import tĩnh `PracticeExamsAttemptsChart`. Comment "Its own chunk (recharts is heavy)" và yêu cầu "không nặng thêm lần mở đầu" không có tác dụng như mô tả. Bundle học viên không bị ảnh hưởng.

Sửa: bỏ `lazy` và comment, hoặc nạp động cả `PracticeExamsAttemptsChart`.

### M3. Focus dự phòng ở thanh chọn hàng loạt không nhìn thấy
`src/features/teacher/table/bulk-action-bar.tsx:24,27`

Sau "Bỏ chọn" hoặc "Xếp lớp" xong, focus về thanh có `tabIndex={-1}` và `outline-none`, người dùng bàn phím không thấy mình đang ở đâu.

Sửa: thêm `focus-visible:ring-2 focus-visible:ring-ring/50`.

### M4. `admin_overview` lỗi thì che luôn thẻ Bài thi đã nộp
`src/routes/admin/overview.tsx:49`

Điều kiện `(overview.data || !overview.error)` ẩn cả 4 thẻ, kể cả thẻ lấy số từ truy vấn hoạt động. Lỗi cũng hiện hai lần (đầu trang và khối Cần xử lý).

Sửa: luôn render `OverviewCounts`, thẻ thiếu số hiện "—" (truyền `null` khi lỗi).

## Đã soát, không thấy lỗi

- **SQL:** `security definer`, `search_path = ''`, kiểm `is_admin()` trước khi đọc dữ liệu, revoke rồi grant đúng `authenticated`; allowlist trong `schema-invariants.sql` và role matrix đã cập nhật. Không trả nội dung đề.
- **Biên ngày giờ VN, bỏ lượt GV/admin:** đúng ở cả 4 nguồn và danh sách gần đây.
- **Frontend cũ với DB mới:** `admin_overview` giữ mọi khoá cũ, chỉ thêm `classesWithStudents`.
- **Tham số URL sai:** `?class=` không phải UUID và `?days=` khác 30 về mặc định; UUID không tồn tại trả số 0.
- **Query key:** có `classId` và `days`; đổi lớp hoặc thời gian không dùng nhầm cache.
- **DialogFrame:** không nơi nào dùng `Dialog.Trigger` nên không mất hành vi cũ; hộp thoại tạo giáo viên rồi hiện mật khẩu là cùng một content; mở từ menu dựa vào animation đóng của menu để còn giữ được mục đang focus (cần giữ animation này).
- **Biểu đồ:** `aria-hidden`, có chú giải và bảng số cho trình đọc màn hình; token màu có đủ sáng và tối.

## Việc nên làm

1. Sửa I1, chạy lại `verify:all`.
2. Chốt cách tính cửa sổ thời gian (I2).
3. M1 đến M4 tuỳ chọn.

## Câu hỏi còn mở

- Số trên thẻ nên theo ngày lịch (khớp biểu đồ) hay cửa sổ trượt (khớp trang Học tập hiện tại)?

## Soát lại sau khi sửa

**Điểm: 8.5/10. Critical: 0. Important: 0. Sáu phát hiện cũ đã xử lý (I2 còn một phần dư nhỏ), thêm 2 điểm Minor.**

Tự chạy: `tsc -b` sạch, eslint các file đã kiểm không báo gì, `verify:breadcrumbs` xanh. Phép tính của `sinceDaysAgo` được thử lại bằng node ở hai phía mốc 00:00 giờ Việt Nam. Không chạy test DB, function, build, trình duyệt.

| Mục | Trạng thái | Căn cứ |
|-----|-----------|--------|
| I1 | Đã xong | `verify:breadcrumbs` xanh. `verify:all` cả chuỗi chưa chạy ở lượt này |
| I2 | Đã xong phần cửa sổ thời gian | `sinceDaysAgo` = 00:00 giờ VN của `hôm nay - (N-1)`, trùng `v_since`. Query key vẫn là `{classId, days}`, không chứa mốc thời gian nên không fetch lặp. Ba nơi dùng (overview, wrong-rate, choices) đi chung `scopeArgs`; `days = null` vẫn là `null` |
| M1 | Đã xong | `classesWithStudents ?? 0`, câu trong docs mô tả đúng |
| M2 | Đã bỏ `lazy`, còn comment sai | Xem N1 |
| M3 | Đã xong (đọc code) | Có `focus-visible:ring-2`; hiển thị thật chờ kiểm trình duyệt |
| M4 | Đã xong | `OverviewCounts` luôn render, thẻ thiếu số hiện "—", lỗi của `admin_overview` chỉ còn ở khối Cần xử lý |

Phần dư của I2: `practice_stats_overview` vẫn chỉ tính đề do admin đang đăng nhập tạo, còn thẻ và biểu đồ tính mọi đề. Chỉ lệch khi có đề do tài khoản khác tạo. Không chặn.

### Mới

- **N1 (Minor):** `src/features/teacher/overview/overview-activity-chart.tsx` còn comment "Its own chunk (recharts is heavy)" trong khi đã import tĩnh. Sửa: bỏ câu đầu.
- **N2 (Minor, do bản sửa I2):** mốc ngày mới áp cho cả tab Thống kê của lớp (admin và giáo viên), còn cột "7 ngày qua" của bảng lớp (`class_list_stats`) vẫn là `now() - 7 ngày`. Trước đây hai số cùng cửa sổ, giờ lượt nộp ở phần đầu cửa sổ trượt (tối đa gần một ngày) có ở bảng lớp mà không có ở tab Thống kê. Các mốc 30 và 90 ngày của `/admin/practice` cũng tính theo ngày lịch. Sửa nếu cần: cho `class_list_stats` cùng mốc (cần migration), hoặc ghi nhận là chấp nhận.

### Chưa chứng minh được (chờ kết quả tester)

AC1, AC2 (chạy `test:admin-activity`, `test:schema`, `verify:role-matrix`), AC6 (375/768/1280, sáng và tối), AC8 (375px và focus sau hộp thoại), AC9 (`verify:student-bundle`). Mốc RPC dưới 300 ms trong plan cũng chưa thấy số đo.
