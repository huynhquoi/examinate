# Đợt 3: trang "Học phí" chung, Excel, tài liệu

## Context Links

- [plan.md](plan.md) · [đợt 1](phase-01-du-lieu-va-rpc-hoc-phi.md) · [đợt 2](phase-02-tab-hoc-phi-trong-lop.md)
- Mẫu: `src/features/teacher/overview/overview-activity-chart.tsx` (biểu đồ cột), `src/features/teacher/export-workbook.ts`, `use-teacher-name.ts`

## Overview

Ưu tiên P2. Code xong, đã review. Đang chờ merge (PR), chưa deploy. Một trang cho cả hai vai trò: giáo viên thấy lớp mình, admin thấy mọi lớp.

## Key Insights

- Bảng breadcrumb lấy mẫu khớp ĐẦU TIÊN, nên `/classes/tuition` phải đứng trước `/classes/:classId`. React Router tự ưu tiên route tĩnh.
- Admin dùng `/admin/tuition` để menu "Lớp học" không sáng cùng lúc.
- `exportWorkbook` chỉ ghi một sheet, nên mỗi bảng một nút xuất. Không cần sửa hàm này.

## Requirements

- **Tổng:** Phải thu, Đã thu, Còn nợ, cùng hai dòng phụ như tab lớp. Ghi rõ có bao nhiêu lớp còn học viên chưa có mức học phí.
- **Biểu đồ thực thu:** 12 tháng gần nhất; tháng hoàn nhiều hơn đóng hiện cột âm. Có bản chữ cho trình đọc màn hình.
- **Bảng từng lớp:** lớp, giáo viên (chỉ admin), trạng thái, sĩ số, phải thu, đã thu, còn nợ. Bấm vào mở tab Học phí của lớp.
- **Danh sách còn nợ:** học viên, lớp, phải đóng, đã đóng, còn nợ; xếp nợ nhiều trước.
- **Lọc:** admin lọc theo giáo viên; bộ lọc áp dụng cho tổng, biểu đồ và cả hai bảng. Lọc nằm trên URL. Lớp đã kết thúc vẫn tính.
- **Excel:** "Xuất từng lớp" và "Xuất danh sách còn nợ". Cột tiền là SỐ, không phải chữ. Đúng bộ lọc đang chọn.

## Architecture

- `src/routes/teacher/tuition.tsx` dùng chung cho hai đường dẫn.
- `src/features/teacher/tuition/`: `use-tuition-overview.ts`, `tuition-monthly-chart.tsx`, `tuition-class-table.tsx`, `tuition-debtor-table.tsx`, `export-tuition.ts`.
- Lối vào: giáo viên có nút "Học phí" ở đầu trang `/classes`; admin có mục "Học phí" trong nhóm Đào tạo.

## Related Code Files

- Tạo: các file ở trên
- Sửa: `src/routes/staff/staff-app.tsx`, `src/routes/staff/admin-shell.tsx`, `src/routes/class-breadcrumbs.ts`, `src/routes/teacher/classes.tsx`, `scripts/verify-breadcrumbs.ts`, `CLAUDE.md`, `docs/deployment.md`

## Implementation Steps

1. Route, breadcrumb, lối vào; thêm ca kiểm breadcrumb cho cả hai đường dẫn.
2. Hook, các con số, biểu đồ, hai bảng, bộ lọc.
3. Xuất Excel, mở file kiểm cột tiền cộng được.
4. `CLAUDE.md`:
   - §1: giữ "Không thương mại hoá", ghi thêm: app chỉ ghi sổ học phí của lớp, không bán quyền dùng app, không thu tiền qua app
   - §2 NEVER #5: `/admin/tuition`
   - §4: cột `tuition_fee`, hai bảng mới, công thức và hàm nội bộ duy nhất
   - §8: các RPC mới vào danh sách dùng `can_manage_class()`
5. `docs/deployment.md`: mục "Học phí" (thứ tự deploy, kiểm nhanh, quay lui) và sửa mục deploy gộp cho khớp migration mới.
6. Chạy `verify:all` ở local, build, rồi đưa agent `reviewer` xem.

## Todo List

- [x] Route, breadcrumb, menu (`routes/teacher/tuition.tsx`, `staff-app.tsx`, `admin-shell.tsx`, `class-breadcrumbs.ts`)
- [x] Tổng, biểu đồ, bảng, bộ lọc (bộ lọc dùng `useTableParams`, nằm trên URL)
- [x] Hai file Excel (`export-tuition.ts`; đã mở file, cột tiền là số và khớp màn hình)
- [x] `CLAUDE.md` (§1, §2, §4, §8), `docs/deployment.md` (mục "Học phí" và mục deploy gộp)
- [x] `verify:all`, review, kiểm giao diện: cả 105 lệnh xanh (chạy thành nhiều đợt); review SEALED 9/10; giao diện kiểm bằng script Chrome tự động, chưa có người bấm thử

## Success Criteria

- Tổng trên trang bằng tổng các tab lớp, cả khi lọc theo giáo viên.
- Giáo viên không thấy lớp, tên hay tiền của giáo viên khác.
- F5 giữ bộ lọc. Menu admin chỉ sáng một mục.
- Excel khớp số trên màn hình.
- Lớp chưa đặt mức hiện "Chưa đặt", không hiện 0 đ.

## Risk Assessment

| Rủi ro | Cách xử lý |
|---|---|
| Người xem cộng Đã thu và Còn nợ rồi thấy lệch Phải thu | Hai dòng phụ kèm giải thích ngắn |
| Vercel lên trước `db push` | Runbook ghi thứ tự; tab và trang mới báo lỗi, phần cũ vẫn chạy |
| Quay lui sau khi đã có dữ liệu thu | Chỉ lùi Vercel, GIỮ bảng và cột |

## Security Considerations

- Repo công khai: tài liệu và test không ghi tên học viên, số tiền thật hay địa chỉ production.
- File Excel có tên học viên và số nợ; chỉ tải về máy người bấm, không lưu ở server.

## Next Steps

Máy này chỉ chạy local. Deploy thực hiện trên máy cá nhân theo runbook.
