# Công thức look — Soft Bordered Pastel

Đọc trước khi viết dòng đầu tiên của phase 02–06. Token nguồn: `src/index.css` (`:root`).
`/t/:token` KHÔNG áp — nó bọc trong `.theme-exam-neutral` (phase 01).

## Card

`<Card>` (`ui/card.tsx`) đã sẵn `rounded-xl border-[1.5px] border-border bg-card` —
**không thêm `shadow-*`**, viền gánh vai trò độ sâu. Dùng thẳng `<Card>`/`<CardHeader>`/
`<CardContent>`, đừng tự viết `<div className="rounded-xl border ...">` song song.

## Section header

`<h2 className="text-lg font-semibold">` + mô tả phụ `text-sm text-muted-foreground`
ngay dưới, cách `gap-1`. Icon `size-5` trước tiêu đề nếu section có hành động đi kèm.
Không dùng `border-b` phân cách — khoảng trắng (`gap-6`/`gap-8`) đã đủ.

## Badge theo ngữ cảnh

`<Badge variant="...">` (`ui/badge.tsx`), chọn theo Ý NGHĨA:

| Ngữ cảnh | variant |
|---|---|
| Listening / Part 1-4 | `listening` |
| Reading / Part 5-7 | `reading` |
| Đúng / đã publish / link còn hiệu lực | `success` |
| Sai / cảnh báo / link đã chặn | `destructive` |
| Nháp / vô hiệu / trạng thái rỗng | `muted` |
| CTA chung khác 5 nhóm trên (hiếm) | `default` |

**Ngoại lệ (phase 01, Key Insight #4):** `review-question-card.tsx` và
`review-navigator.tsx` hardcode `emerald-*`/`red-*` cho đúng/sai — ĐÓNG BĂNG, giữ
nguyên, không đổi sang `success`/`destructive`.

## Nhịp spacing

Bội số 4px: `gap-2` (8px, cụm nhỏ icon+label) · `gap-4` (16px, giữa field/item) ·
`gap-6` (24px, giữa block) · `p-4` (card nhỏ) · `p-6` (card thường, khớp
`CardContent` mặc định). **Cấm `gap-3`/`p-3`/`gap-5`/`p-5`** — lẻ nhịp.

## Icon theo hành động

`lucide-react`, `strokeWidth` cố định 1.75 toàn app (`svg.lucide` trong `index.css`) —
KHÔNG truyền prop `strokeWidth`. `size-4` mặc định trong nút/badge/dòng bảng, `size-6`
cho trạng thái rỗng. **Không emoji làm icon chức năng.**

| Hành động | Icon | Hành động | Icon |
|---|---|---|---|
| Thêm mới | `Plus` | Tải xuống | `Download` |
| Sửa | `Pencil` | Tải lên | `Upload` |
| Xoá | `Trash2` | Nghe (Listening) | `Headphones` |
| Sao chép link/token | `Copy` | Đọc (Reading) | `BookOpen` |
| Publish/mở | `Eye` | Thời gian/hạn | `Clock` |
| Ẩn/đóng | `EyeOff` | Học sinh/lớp | `Users` |
| Chặn link | `Ban` | Đề thi | `FileText` |
| Mở lại link | `RotateCcw` | Trạng thái rỗng | `Inbox` |
