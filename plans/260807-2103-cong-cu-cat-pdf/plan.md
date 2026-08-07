---
status: completed
work_type: feature
spec_waived: "Tắt — không cần lớp spec (Recommended cho project này)"
created: 2026-08-07
completed: 2026-08-07
---

# Công cụ cắt trang PDF (GV)

GV chọn một file PDF (sách scan) trên máy → nhập khoảng trang → tải về file PDF chỉ chứa đúng khoảng đó. **Toàn bộ xử lý trong RAM tab trình duyệt** — không request nào rời máy, không byte nào lên Supabase Storage hay DB.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — NEVER #6 (không commit nội dung đề), NEVER #8 (không route public), §12 (bản quyền).
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260807-2103-pdf-page-cutter-teacher-tool.md) — vì sao client-side, vì sao không làm khung xem trước trang, vì sao chưa Web Worker. **Đọc trước khi sửa bất kỳ quyết định nào ở đây.**

**Không `blockedBy` plan nào.** Độc lập hoàn toàn: không schema, không migration, không Edge Function, không chạm luồng thi thật hay luồng nhập đề Excel. Chỉ **thêm file mới** + hai chỗ chỉnh nhỏ (`teacher-app.tsx` đăng ký route, `teacher-shell.tsx` thêm mục nav).

---

## Trục thiết kế — đọc trước mọi phase

```
chọn file ──> chặn theo size ──> đọc số trang ──> nhập start/end ──> cắt ──> Blob ──> <a download>
  File API      lib thuần          lib thuần          UI          lib thuần   hook       hook
```

Ba lớp, đúng khuôn bộ cắt băng đã có trong repo (`slice-mp3.ts` → `use-tape-cutter.ts` → `tape-cutter-panel.tsx`):
**lib thuần** (`src/lib/pdf-cutter/**` — không DOM, test bằng Node) → **hook** (File/Blob/download) → **component**.

Hệ quả: **không file nào của luồng thi, luồng nhập đề, hay `supabase/` bị mở ra.** Phase nào thấy mình đang sửa Edge Function, migration, hay route học sinh là đã đi chệch — dừng lại.

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc |
|---|-------|-----------|--------|-----------|
| 01 | [Lõi cắt PDF + verify script](phase-01-loi-cat-pdf-va-verify-script.md) | ✅ xong | M | — |
| 02 | [UI, route, nav](phase-02-ui-route-va-nav.md) | ✅ xong | M | 01 |
| 03 | [Kiểm thử tay + hoàn thiện](phase-03-kiem-thu-tay-va-hoan-thien.md) | ✅ xong | S | 02 |

Chuỗi tuyến tính, không phase nào chạy song song được: 02 cần hai hàm thuần của 01; 03 kiểm thứ 02 dựng ra. Đổi lại 01 tự đứng được — làm xong là đã có lõi kiểm chứng bằng test tự động, trước khi động tới UI.

## Quyết định đã chốt (không mở lại trong lúc code)

| # | Quyết định | Lý do ngắn |
|---|---|---|
| 1 | `pdf-lib`, KHÔNG `pdfjs-dist` | Không làm xem trước trang → không cần bộ render. OS đã có trình xem PDF |
| 2 | GV tự dò số trang bằng trình xem PDF của máy | Xây lại khung xem trước là làm trùng việc OS đã làm (YAGNI) |
| 3 | Một khoảng mỗi lần | Yêu cầu đúng như vậy. Nhiều khoảng = nhiều state, chưa ai cần |
| 4 | Chặn cứng ở 500MB, kiểm **trước** khi đọc bytes | Không có đường nào một file 500MB vào RAM rồi mới bị từ chối |
| 5 | Không Web Worker ở bản đầu | `pdf-lib` là code đồng bộ → tab đứng hình. Chấp nhận + cảnh báo. Đo trước, tối ưu sau |
| 6 | Route trong `RequireAuth`, chưa làm trang hub công cụ | NEVER #8 không có ngoại lệ. Một công cụ thì chưa cần hub |
| 7 | Test bằng `scripts/verify-pdf-cutter.ts` chạy Node | `pdf-lib` chạy được trong Node → lõi test được không cần browser, đúng tiền lệ `verify:browser-audio-cut` |

## Ngoài phạm vi

- **Piece B (đưa nội dung qua Gemini API để sinh đề)** — consultation RIÊNG. **Không placeholder, không TODO comment, không field dự phòng** trong code phase này.
- Khung xem trước trang, Web Worker, cắt nhiều khoảng một lần, trang hub liệt kê công cụ, xoay/ghép/nén PDF.
- Mọi thay đổi schema, Edge Function, hay luồng nhập đề Excel.

## Rủi ro chính

| Rủi ro | Mức | Phase | Giảm thiểu |
|--------|-----|-------|-----------|
| Test chỉ đếm số trang → cắt **nhầm đoạn** vẫn xanh | **Cao** | 01 | Fixture đánh dấu danh tính trang bằng chiều rộng; assert cả thứ tự |
| File PDF sách thật lọt vào git (NEVER #6) | **Cao** | 01, 03 | `*.pdf` vào `.gitignore` ở phase 01, **trước** khi có lý do đặt file PDF cạnh repo |
| pdf-lib lọt vào bundle trang thi | Trung | 02 | Chỉ import từ subtree `/teacher` (sau biên `React.lazy`); `verify:student-bundle` đo |
| Tab đứng hình, GV tưởng hỏng, bấm lại nhiều lần | Trung | 02 | Nhả một nhịp cho browser vẽ trạng thái `cutting` trước khi cắt; disable nút |
| File sát 500MB đẩy tab OOM | Trung | 02, 03 | Catch → "thử khoảng trang nhỏ hơn". Không chặn được từ code |
| "0 request" bị kiểm sai cách → kết luận sai | Trung | 03 | Cách đọc Network tab viết rõ trong phase 03 |
| Số trang PDF lệch số trang in (bìa, mục lục) | Thấp | 02 | Đã chấp nhận (brainstorm). Một câu chỉ dẫn trên UI |

## Chặn ngoài code

`npm install pdf-lib` — dependency mới duy nhất của plan này. Mọi thứ còn lại đã có trong repo.

## Câu chưa giải quyết

1. **`verify:student-bundle` chỉ cấm đúng một marker (`@tanstack/react-query`).** pdf-lib nằm trong subtree `/teacher` nên rào cấu trúc đã đủ, nhưng không có test nào canh riêng nó. Mở rộng `BANNED` thành mảng là việc nhỏ — **cố ý chưa làm** (YAGNI: chưa có đường nào để nó trôi sang bundle học sinh). Nếu sau này có công cụ GV thứ hai kéo thêm dep nặng thì làm lúc đó.
2. **Hai lần parse PDF** (`readPdfPageCount` rồi `cutPdfPages`) — đánh đổi có chủ ý để lib thuần chỉ nhận bytes. Lối ra nếu đo thấy chậm: giữ `PDFDocument` đã parse trong `useRef`, đúng khuôn `LoadedTape` của `use-tape-cutter.ts`. Đừng làm trước khi đo.
3. **Con số thời gian cắt trên file thật chưa biết.** Phase 03 ghi lại — đó là dữ liệu cho quyết định Web Worker sau này, không phải cảm giác.
