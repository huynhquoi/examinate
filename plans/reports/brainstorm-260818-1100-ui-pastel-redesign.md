# Brainstorm: Redesign UI toàn app — Soft Bordered Pastel

## Commission
Redesign UI toàn bộ app (khu học sinh + khu GV) theo phong cách trendy hiện đại, màu pastel nhạt
(xanh nhạt/hồng nhạt), có border rõ, bo góc mềm, KHÔNG gradient. Restructure layout cho hợp lý.
Thêm bộ icon. Riêng màn hình làm bài thật (`/t/:token`) giữ tối giản như hiện tại — không đổi để
tránh phân tán tập trung lúc thi 2 tiếng.

## Hiện trạng (đọc trước khi brainstorm)
- Theme hiện tại (`src/index.css`) là shadcn mặc định, **hoàn toàn không màu** (mọi oklch chroma = 0).
- Chỉ 1 component shadcn được cài: `button.tsx`. Phần lớn UI style tay bằng Tailwind trực tiếp.
- Không có thư viện icon nào đang dùng.
- Font Montserrat đã cố định theo CLAUDE.md — không đổi.
- `--radius` hiện = 0.625rem (10px).

## Path đã chọn: Soft Bordered Pastel (khuyến nghị, user xác nhận)
So với 2 path còn lại:
- **Claymorphism/Chunky Edu** (viền dày 4px, double-shadow, bo 22px) — bị loại: quá "trẻ con" cho
  đối tượng ôn thi TOEIC (HS lớn/người đi làm), tốn công CSS hơn, khó giữ khu GV nhìn nghiêm túc.
- **Two-Tone Section Coding** (chỉ tint nền theo vùng, gần như giữ nguyên hiện tại) — bị loại: quá
  an toàn, không đạt độ "trendy" người dùng muốn, dễ tint màu tràn lan không kiểm soát.

Path chọn: card nền trắng, viền màu mảnh (xanh/hồng nhạt tuỳ ngữ cảnh) gánh phần "độ sâu" thay vì
shadow, bo góc 14-16px. Tham khảo: kỷ luật layout + viền của Linear/Cal.com, cách áp màu pastel theo
ngữ cảnh của Duolingo (không lấy độ đậm màu/chunky của Duolingo).

## Design tokens đề xuất (để `/tkm:create-plan` triển khai chi tiết)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--radius` | 0.875rem (14px), thay cho 0.625rem hiện tại | Card, button, input |
| `--primary` (blue) | oklch tương đương #3B82F6 | CTA chính, nút, link |
| `--primary-soft` | oklch tương đương #DBEAFE / border #BFDBFE | Background/border tag "Listening" |
| `--accent-pink` | oklch tương đương #EC4899 | CTA phụ, highlight |
| `--accent-pink-soft` | oklch tương đương #FCE7F3 / border #FBCFE8 | Background/border tag "Reading" |
| `--border` | nâng độ tương phản nhẹ so với hiện tại (oklch ~0.88, cool-tone) | Border mặc định, thay vai trò shadow |
| `--foreground` | giữ dark neutral, có thể ngả xanh rất nhẹ cho ấm hơn thuần đen-trắng | Text |
| Destructive/success | giữ semantic đỏ hiện có; thêm pastel green (#DCFCE7 bg / #86EFAC border) cho trạng thái đúng/thành công | Badge kết quả, trạng thái |

**Nguyên tắc:** border thay shadow làm nhiệm vụ tạo chiều sâu — KHÔNG dùng `box-shadow` trang trí,
KHÔNG gradient. Border màu theo ngữ cảnh (xanh cho Listening/khu học, hồng cho Reading/khu khác) chứ
không áp một màu cho toàn app.

## Icon
Thêm `lucide-react` (chuẩn ghép cặp với shadcn/ui, SVG, theo token stroke-width nhất quán 1.75-2,
size 16/20/24). Không dùng emoji làm icon chức năng.

## Phạm vi loại trừ (bất biến, không đổi trong redesign này)
- `/t/:token` (màn làm bài thật) — giữ nguyên style tối giản/trung tính hiện tại. Timer, câu hỏi,
  option — không áp màu pastel, không đổi layout, tránh phân tán tập trung lúc thi.
- Không đổi component library (vẫn shadcn/ui + Tailwind v4), không đổi font (Montserrat).
- Không đổi logic/behavior — đây là redesign thuần visual + layout, không chạm business logic.

## Layout restructure
Không có complaint cụ thể về layout hiện tại — restructure sẽ là hệ quả tự nhiên khi áp dụng lại
theo card-based grouping (Card component thay vì div rời rạc), spacing rhythm nhất quán 4/8px, và
phân cấp section rõ theo từng màn hình cụ thể lúc implement — quyết định chi tiết từng màn để trong
plan, không cố định cứng ở bước brainstorm này.

## Rủi ro cần theo dõi
- Retheme `index.css` ảnh hưởng TOÀN BỘ app cùng lúc — cần review từng route sau khi đổi token để
  bắt các chỗ hardcode màu xám/đen cũ chưa dùng token (dễ bị "loang lổ" 2 style).
- Route `/t/:token` phải test kỹ để chắc không vô tình lây style mới qua các component dùng chung
  (vd `button.tsx` nếu bị recolor theo primary mới — cần audit xem `/t/:token` có dùng chung
  component không, hoặc scope class cho riêng route thi).
- Thêm `lucide-react` là dependency mới — kiểm tra bundle size, nhưng ở quy mô app này không đáng lo.

## Đo lường thành công
- Toàn app (trừ `/t/:token`) dùng token pastel mới nhất quán, không còn giá trị hex/oklch hardcode
  rải rác ngoài `index.css`.
- `/t/:token` giữ nguyên visual/behavior — diff trước/sau không đổi màu sắc màn thi.
- Build không lỗi type/lint, `npm run build` pass.

## Việc tiếp theo
User cần chốt: có muốn `/tkm:create-plan` để lên blueprint chi tiết từng phase (token → component →
từng route) trước khi implement không, hay để implementer tự triển khai luôn theo report này.
