# Tách khu admin và giáo viên

Trạng thái: đã chốt với chủ dự án và code xong 2026-12-24. Thay quyết định số 10 (URL) của `brainstorm-261224-1908-phan-quyen-admin-teacher-student.md`.

## Vấn đề

PR #13 để giáo viên quản lý lớp ở `/teacher/*`, tự luyện tập ở `/`: hai khung, phải nhảy qua lại. Admin và giáo viên lại dùng chung một khung quản lý.

## Các hướng đã xét

| Hướng | Ưu | Nhược |
|---|---|---|
| A. Giữ `/teacher` + `/admin` | Không phải làm gì | Giáo viên đổi khung liên tục |
| **B. Giáo viên ở `/` thêm menu, admin ở `/admin`** (chọn) | Đúng cách dùng thật; mỗi role một trang chính | Sửa route, menu, breadcrumb; phải giữ bundle học sinh sạch |
| C. Một khung chung cho cả 3 role | Ít khung nhất | Admin 7 mục + 5 mục học sinh trong một menu; đề lẫn với luyện tập |

## Đã chốt

- **Giáo viên:** trang chính `/` như học sinh; sidebar thêm nhóm Quản lý → Lớp học. Route: `/classes`, `/classes/:classId`, `/students/:studentId`, `/students/:studentId/{practice,dictation}/:attemptId`.
- **Admin:** đăng nhập xong vào `/admin`. Lớp và chi tiết học viên nằm ở `/admin/classes/*`, `/admin/students/*`. Vẫn mở được `/` (link "Xem trang học sinh" và link quay lại).
- **`/teacher/*`:** bỏ; mọi link cũ chuyển sang `/admin/*` tương ứng (prod trước nay chỉ admin dùng `/teacher`).
- **Không đổi:** database, Edge Function, RLS, `requireRole()`.
- Làm trong PR #13, trước đợt deploy 3, để giáo viên không bao giờ thấy `/teacher`.

## Rủi ro và cách chặn

- **Bundle học sinh:** route `/classes`, `/students` nằm trong khung học sinh nhưng phải lazy, `QueryClientProvider` chỉ bọc phần đó. `verify:student-bundle` giữ nguyên yêu cầu.
- **"Đăng nhập xong vào /admin" chỉ áp dụng lúc vừa đăng nhập** (kể cả Google quay về `/`). Áp dụng cho mọi lần mở `/` thì admin không xem được trang học sinh.
- **Trang dùng chung hai đường dẫn:** link trong trang lớp/học viên lấy gốc từ khu đang đứng, không viết cứng.
- **Thu từ vựng** (`VocabCaptureProvider`) không bọc trang giáo viên xem bài của học viên.
- Học sinh mở `/classes`: báo không có quyền, không tải dữ liệu. Admin mở `/classes`: chuyển sang `/admin/classes`.

## Đo thành công

- Giáo viên làm mọi việc mà không rời khung `/`; mở `/admin` bị chặn và không có request dữ liệu.
- `grep -rn "/teacher" src` chỉ còn phần chuyển hướng link cũ.
- `verify:student-bundle`, `verify:breadcrumbs`, `verify:role-matrix` xanh; đi hết các luồng 3 role trên trình duyệt.
- CLAUDE.md §1, §2 #5, §7, §10 và runbook khớp route mới.

## Câu hỏi còn mở

Không có.
