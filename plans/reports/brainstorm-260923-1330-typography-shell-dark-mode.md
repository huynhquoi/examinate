# Brainstorm — Thang cỡ chữ + khung trang mới + dark mode

Nhánh: `feat/ui-ux-improvements` · 2026-09-23

## Commission

Sửa UI/UX nhánh riêng, không trên `main`. Việc đầu: chuẩn hoá cỡ chữ, đổi menu GV sang dọc, header thương hiệu + breadcrumb, bật dark/light mode.

Tách 3 phần độc lập, làm theo thứ tự: **(1) thang chữ → (2) dark mode → (3) khung trang**. Khung trang cần token màu 2 mode sẵn.

## Hiện trạng (audit)

- `body` không đặt cỡ chữ → mặc định 16px; `text-sm` gắn tay ~349 chỗ
- Tiêu đề: `text-lg` (~30 chỗ) / `text-xl` (5 chỗ), `font-semibold`
- Không còn `text-xs` nào — commit `76eaea4` (T8) nâng sàn 14px. **Quyết định này nay được đảo có chủ đích** (12px cho note/badge/toast/noti)
- Dark: token `.dark` có ở `src/index.css:158`, chưa có toggle
- Menu GV: thanh ngang trong `src/routes/teacher/teacher-shell.tsx`; HS: sidebar trong `src/routes/practice-shell.tsx`

## Quyết định đã chốt

### 1. Thang chữ (dùng thang Tailwind sẵn có, không tạo token riêng)

| Vùng | Tiêu đề trang/dialog/card | Base | Menu | Note/badge/toast/noti |
|---|---|---|---|---|
| App chung | 20px `text-xl font-bold` | 14px `text-sm` (đặt ở `body`) | 16px `text-base font-bold` | 12px `text-xs` |
| Màn làm bài (`/t/:token`) | 20px `font-bold` | 16px `text-base` | — | ngoại lệ cho phép |

- Giữ nguyên: đồng hồ, số điểm lớn, input/textarea 16px (chống iOS auto-zoom)
- Chú thích chart `text-[11px]` → `text-xs`
- 12px: implementer liệt kê từng chỗ để duyệt, không thay cơ học

### 2. Dark/light mode
- Mặc định theo `prefers-color-scheme`, lựa chọn lưu localStorage (try/catch)
- Toggle đặt ở khối tài khoản cuối sidebar
- `.theme-exam-neutral` của màn thi phải vẫn cô lập (xem comment `@theme inline` trong `index.css`)

### 3. Khung trang (GV + HS dùng chung kiểu; màn thi `/t/:token` KHÔNG dùng)

- **Header**: full width (1280 chỉ là khung Figma), flex column
  - Dòng 1: `padding 4px 16px`, space-between, chữ "Lyn TOEIC" 32px, Montserrat 800, tracking khít — tạm tới khi có logo
  - Dòng 2: `padding 12px 16px`, breadcrumb sinh theo route; tên đề lấy từ data trang đã tải, không thêm request
- **Sidebar**: 220px, cao `100vh - header`, padding 0, flex column space-between; trên = menu, dưới = tài khoản + toggle theme
  - Item: 220px, `padding 20px 16px`, gap 8px, 16px bold
  - Active: `border-left 3px` primary + nền active (`primary-soft`); inactive giữ viền 3px trong suốt (không xô chữ)
  - Mobile < 640px: thu thành nút ☰ mở drawer
- **Main content**: `padding 24px`, flex column, `align-items: flex-start`, `gap 40px`, `flex: 1 0 0`, `align-self: stretch`

## Cần để ý

- **`gap 40px` chỉ tác dụng lên con trực tiếp của main.** Page nào render 1 div bọc ngoài thì gap không thấy; page nào render nhiều khối sát nhau sẽ giãn 40px. Rà từng page.
- **`align-items: flex-start`** làm con co theo nội dung, không giãn full width → bảng/card có thể hẹp lại. Page cần full width phải tự `w-full`/`self-stretch`
- Comment ở `teacher-shell.tsx`: main KHÔNG kẹp bề rộng — trang sửa đề cần `max-w-[90vw]`. Giữ nguyên nguyên tắc
- 12px đảo quyết định sàn 14px — cập nhật plan cũ `260820-2236-.../phase-06` bằng ghi chú, không sửa lịch sử
- Không đụng logic thi: 5 edge function, timer, audio

## Validation

- `grep text-lg` trong `src/` = 0 cho tiêu đề; không còn `text-[11px]`
- Toggle dark: reload giữ mode; xoá localStorage → theo OS
- Màn `/t/:token` vẫn màu trung tính, không có header/sidebar mới
- Mobile 375px: không cuộn ngang, sidebar là drawer
- Breadcrumb đúng ở `/teacher/exams/:id/edit`, `/results`, `/attempts`, `/students/:id/practice`
- `npm run build` + `npm run lint` sạch

## Câu hỏi mở

- Chưa có
