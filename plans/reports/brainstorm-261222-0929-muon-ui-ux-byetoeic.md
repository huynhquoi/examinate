# Brainstorm: mượn UI/UX từ byetoeic.com

Phiên 2026-12-21 → 2026-12-22. Trạng thái: **ĐÃ CHỐT thiết kế — CHỜ sổ từ/flashcard (`feat/vocab-flashcard`) merge
vào main rồi mới lập plan và triển khai** (user yêu cầu).

## Bối cảnh

- User muốn "clone một số UI/UX" của byetoeic.com.
- Đã xem (chụp headless 1440px + đọc text): `/`, `/mock-test`, trang một đề, trang chọn phần, `/listening`,
  `/vocabulary`, `/grammar`, `/blog`. Màn làm bài, kết quả, flashcard của họ bắt đăng nhập Google → CHƯA xem.
- Ảnh chụp KHÔNG lưu vào repo (repo public, ảnh chứa tài sản thương hiệu bên thứ ba).
- Nhận định: app đã có gần đủ tính năng tương ứng (lọc tag, full test/Part, lịch sử, kết quả theo Part, sổ từ +
  FSRS, nghe điền từ). Khác biệt nằm ở trình bày và vài tiện ích, không phải tính năng.

## So sánh

| Màn | byetoeic | App hiện tại |
|---|---|---|
| Danh sách đề | Card ngang 2 cột, 2 nút "Thi thử"/"Luyện tập" ngay trên card; chip bộ đề kèm số đề; panel "Lịch sử luyện đề" cố định bên phải | Card vuông 2→6 cột (`exam-card.tsx`), bấm card rồi mới chọn chế độ |
| Chi tiết đề | Card đầu trang + 3 ô thông số; thanh % đúng theo Part; link đề trước/sau | `PageHeader` + 2 tab, ô chọn Part, lịch sử bên dưới |
| Player nghe | Đổi tốc độ, lặp A-B | `<audio controls>` thô, không có `playbackRate` ở đâu cả |
| Luyện nghe | Liệt kê từng đoạn xuyên mọi đề, lọc Part; badge Part có màu, dòng nguồn "2024 · Test 4 · Part 4", trạng thái | Chọn đề trước → chọn đoạn |
| Giao diện | Nền trắng, primary xanh lá, chip viền pill, tab segmented pill | Nền navy nhạt + card kem (chốt 2026-12-08) |

## KHÔNG mượn

| Thứ | Lý do |
|---|---|
| Xếp hạng / Thách đấu / Bảng vàng | Phải hiện tên học viên cho người khác; tên roster LÀ credential → vi phạm NEVER #6 |
| Landing page, đăng nhập Google, gói Pro | NEVER #5 (không route public); app không thương mại |
| Bộ từ soạn sẵn (600 TOEIC words…) | Không có nội dung; vướng bản quyền |
| Hình minh hoạ, logo, câu chữ, bảng màu của họ | Tài sản thương hiệu; chỉ mượn bố cục + tương tác |
| Ô "Độ khó" | Không có dữ liệu độ khó |
| Ô thời gian "Listening 45' + Reading 75'" | Sai với đồng hồ chung 120' liên tục (§3) |
| % theo Part gộp cả lớp | User chọn số liệu cá nhân |

## Quyết định đã chốt

| # | Câu hỏi | Chốt |
|---|---|---|
| D1 | Mượn phần nào | Bố cục + tương tác. GIỮ theme navy/kem hiện tại |
| D2 | Hạng mục | Cả 4: H1 player, H2 card + panel lịch sử, H3 chi tiết đề, H4 luyện nghe xuyên đề |
| D3 | % đúng theo Part | Của riêng học viên, gộp mọi lượt đã nộp của em đó trên đề đó |
| D4 | Chỗ đặt luyện nghe xuyên đề | Tab "Theo Part" trong `/dictation`, cạnh danh sách theo đề |
| D5 | Nút "Full test" trên card | Dialog xác nhận → mới vào `/do` |
| D6 | Phím tắt player | Nút + phím tắt Alt/Option, chạy được khi đang gõ trong ô điền |
| D7 | Nhánh | Nhánh mới từ main, SAU khi merge `feat/vocab-flashcard` |
| D8 | Plan | Lập khi bắt đầu làm (`/tkm:create-plan` với biên bản này), không lập bây giờ |

## Thiết kế từng hạng mục

### H1 — Player nghe (chỉ frontend)

- Một component dùng chung thay `<audio controls>` ở `DictationPlayer` và các trang xem lại (tab Đáp án,
  `/history/:id`, `/dictation/history/:id`, trang GV). Lúc plan: grep mọi chỗ đang dùng `controls`.
- Điều khiển: phát/dừng, lùi 3 giây, tốc độ (0.75 / 1 / 1.25), lặp A-B (đặt A, đặt B, xoá), thanh tua.
- Phím: `Alt` + phím, so theo `e.code` (Option trên macOS sinh ký tự như ®, `e.key` sai), `preventDefault`, bỏ
  qua khi `e.isComposing` (bộ gõ Telex). Né `Alt+D/E/F` (Chrome Windows: thanh địa chỉ/menu).
- KHÔNG đụng màn đang làm bài `/practice/:id/do`: §6 phát tuần tự, không controls — giữ nguyên.
- Không ký lại URL khi đổi tốc độ/tua (§6: ký lại = cache bust).

### H2 — Card đề + panel lịch sử (`/practice`)

- Card ngang: tiêu đề, meta "N câu · 120 phút" (chỉ khi đủ Nghe + Đọc), tag, badge Nghe/Đọc, trạng thái tiến độ.
- 2 nút: "Full test" (chỉ khi đề đủ Nghe + Đọc) và "Luyện Part" (→ `/practice/:examId`).
- "Full test" → dialog: 200 câu, 120 phút chạy liên tục, audio tự phát không tua, F5/đóng tab mất đáp án nhưng
  đồng hồ vẫn chạy → Bắt đầu → `/practice/:id/do` (dùng `buildPracticeDoSearch` có sẵn). Huỷ = không tạo lượt.
- Panel phải "Lịch sử gần đây": dùng `usePracticeHistoryList` mà hub ĐÃ gọi sẵn → không thêm request. Sticky, thu
  gọn được.
- Chip tag kèm số đề: `practice-hub` cần trả thêm count theo tag (chỉ đếm `is_disabled = false`) → backend nhỏ.
- Lưu ý: thay lưới vuông 2→6 cột vừa đo/chỉnh ngày 2026-12-08 (handoff §3.1).

### H3 — Trang chi tiết đề (`/practice/:examId`)

- Card đầu trang, 3 ô: Số câu · Thời gian full test 120' (không tách 45/75) · Số lượt bạn đã nộp. Kèm tag.
- Thanh % đúng theo Part của chính em + câu "Part yếu nhất của bạn: Part X (Y%)"; empty state khi chưa có lượt.
- Backend: action mới, vd `practice-history?action=part-stats&examId=` → `{part, correct, total}[]`.
  `studentId` từ `resolveIdentity` (NEVER #7). Đi theo luật của lịch sử (lượt đã nộp), không phải luật luyện mới.
- Link đề trước/sau ở cuối trang.
- Giữ 2 tab Thông tin đề / Đáp án-transcript (A3, §8).

### H4 — Luyện nghe xuyên đề (tab "Theo Part" trong `/dictation`)

- Tab mới trong `DictationSectionLayout`, cạnh danh sách theo đề và Lịch sử.
- Danh sách đoạn Part 1–4 có audio của mọi đề `is_disabled = false`. Card: badge Part có màu riêng, nhãn
  "Câu n / Hội thoại n / Bài nói n", nguồn "<tên đề> · Part X", thời lượng, trạng thái (chưa làm / đã làm + điểm
  tốt nhất).
- Lọc theo Part (chip) + chỉ hiện đoạn chưa làm; phân trang 20/trang.
- Bấm → `/dictation/:examId/:groupId` (route có sẵn), KHÔNG làm màn làm bài mới.
- Backend: action danh sách mới. Gate `identityToken` + `is_disabled` (NEVER #8). Payload CHỈ có metadata — không
  `transcript`/`dictation_template`; đáp án ô vẫn chỉ về qua `dictation-submit` (§8).
- "Mix ngẫu nhiên" của byetoeic: chưa làm (YAGNI).

## Thứ tự đề xuất

1. H1 — chỉ frontend, đáng giá nhất so với công.
2. H2 — chủ yếu frontend, count tag là backend nhỏ.
3. H3 — endpoint `part-stats`.
4. H4 — endpoint danh sách + tab.

H1 và H2 độc lập, làm song song được. H3/H4 thêm Edge Function vào hàng đợi deploy (đang chờ B2 + sổ từ theo
`docs/deployment.md`).

## Rủi ro cần canh

- **% theo Part:** câu bỏ trống có thể KHÔNG có hàng `practice_answers` → mẫu số phải lấy từ số câu trong phạm vi
  lượt, không phải số hàng đáp án. Kiểm schema lúc plan.
- **Phím Alt:** khác nhau giữa macOS/Windows/Linux (AltGr); phải thử cùng bộ gõ tiếng Việt.
- **Lưới card:** H2 đổi lại phần user vừa tinh chỉnh → nên có mockup/ảnh trước khi code.
- **`verify:student-bundle`:** hook mới phía học viên là React thuần, KHÔNG TanStack Query (§7).
- File > 200 dòng → tách (player dễ phình: điều khiển, phím tắt, A-B tách module).

## Đo thành công

- Player: tốc độ/lùi/lặp A-B chạy trên Chrome, Safari, mobile; phím Alt chạy khi đang gõ ô điền, không phá gõ dấu.
- Hub: vào full test ≤ 2 thao tác (nút card → Bắt đầu); huỷ dialog không tạo lượt.
- Chi tiết đề: % theo Part khớp tổng cộng dồn từ trang kết quả từng lượt.
- Luyện nghe: đề `is_disabled` biến khỏi tab Theo Part; test khẳng định payload danh sách không chứa transcript.
- `npm run verify:offline` xanh.

## Tiếp theo

1. Làm xong + merge `feat/vocab-flashcard`.
2. Tách nhánh mới từ main, chạy `/tkm:create-plan` với biên bản này.

## Câu hỏi còn mở (quyết lúc plan)

1. `/dictation` (danh sách theo đề) dùng card mới hay giữ card cũ? Nút trên card sẽ khác ("Nghe điền từ").
2. Panel lịch sử dưới `lg`: ẩn hay chuyển xuống dưới lưới?
3. Đề trước/sau: theo thứ tự nào, có áp bộ lọc tag đang chọn không?
4. Tốc độ phát có nhớ qua các đoạn (`safeLocalStorage`) không?
5. Bộ phím Alt cụ thể.
6. Số đề theo tag trên chip: làm hay bỏ nếu tốn?
