# Phase 01 — Lõi cắt PDF + verify script

**Ưu tiên:** Cao · **Trạng thái:** ✅ xong · **Effort:** M · **Phụ thuộc:** —

Hai hàm thuần trong `src/lib/pdf-cutter/`, một suite verify chạy bằng Node, một dòng `.gitignore`. Không DOM, không React, không mạng.

## Context

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260807-2103-pdf-page-cutter-teacher-tool.md)
- Mẫu để bắt chước — lib thuần: `src/features/teacher/import/audio-cut/slice-mp3.ts` (hàm thuần nhận `Uint8Array`, lớp lỗi riêng `Mp3ParseError`, doc-comment nói VÌ SAO)
- Mẫu để bắt chước — verify: `scripts/verify-browser-audio-cut.ts` (fixture tự dựng trong bộ nhớ, `makeHarness()`, `harnessCountsFailures()`, `process.exit(h.summary(...))`)
- Harness: `scripts/lib/verify-harness.ts`
- Phải sửa: `package.json` — `dependencies`, chuỗi `verify:offline` (dòng 58), chuỗi `verify:all` (dòng 34)
- Phải sửa: `.gitignore` — khối `=== Nội dung đề — NEVER commit (CLAUDE.md NEVER #6) ===`

## Key Insights

**`pdf-lib` chạy được cả trong Node — nên lõi test được mà không cần browser.** Đúng tiền lệ `slice-mp3.ts`: hàm nhận `Uint8Array`, không chạm `File`, `Blob`, `document`, `URL`. Verify script tự dựng PDF fixture bằng chính `pdf-lib` (`PDFDocument.create` + `addPage`) — **không file mẫu nào được commit**. Một PDF mẫu nằm trong repo là đúng loại rủi ro NEVER #6 vào ngày ai đó thay nó bằng trang sách thật.

**Số trang đúng CHƯA ĐỦ — phải chứng minh đúng NHỮNG TRANG ĐÓ.** `pdf-lib` không bóc được text nên không so nội dung được. Cách rẻ: fixture đánh dấu danh tính trang bằng **kích thước** — trang thứ `i` (1-indexed) rộng `200 + i` pt. Cắt `[5,8]` xong, bốn trang kết quả phải rộng đúng 205/206/207/208 **theo thứ tự**. Một phép kiểm chỉ gọi `getPageCount()` sẽ xanh cả khi hàm cắt lấy nhầm đoạn — đó là loại test tệ nhất: có mà không bảo vệ gì.

**`*.pdf` phải vào `.gitignore` Ở PHASE NÀY, không phải phase cuối.** Phase 03 test tay bằng sách scan thật; tới lúc đó file đã nằm trên máy rồi. Khối "Nội dung đề" hiện chặn `*.xlsx` và media âm thanh — sách PDF là **cùng loại nội dung**, chỉ khác đuôi. Đã kiểm: `git ls-files` không có file `.pdf` nào, nên thêm dòng này không bỏ rơi file đang được theo dõi.

**Ngưỡng 500MB kiểm TRƯỚC khi chạm pdf-lib.** `validatePdfFile` chỉ đọc `file.size` — nó **không nhận bytes**, nên về mặt kiểu dữ liệu không tồn tại đường nào để một file 500MB được đọc vào RAM rồi mới bị từ chối.

**1-indexed inclusive, vì đó là con số GV đọc trên trình xem PDF.** `copyPages` của pdf-lib nhận chỉ số 0-based. Quy đổi ở **đúng một chỗ** (`cutPdfPages`), và có phép thử neo chính chỗ đó: cắt `[1,1]` phải ra trang rộng 201, không phải 202.

**Hai lần parse là đánh đổi có chủ ý.** `readPdfPageCount` parse lần một để UI hiện "Tổng N trang"; `cutPdfPages` parse lần hai lúc cắt. Đổi lại: lib chỉ nói chuyện bằng `Uint8Array`, test không phải mint đối tượng của thư viện, và hook không phải giữ trạng thái nội bộ của pdf-lib. Nếu file lớn đo thấy chậm gấp đôi thì lối ra đã có tiền lệ (`LoadedTape` trong `use-tape-cutter.ts`) — nhưng **đừng làm trước khi đo**.

## Requirements

### `src/lib/pdf-cutter/validate-pdf-file.ts`

```ts
export const MAX_PDF_BYTES = 500 * 1024 * 1024
/** null = hợp lệ. Chuỗi = thông báo tiếng Việt hiện thẳng lên UI. */
export function validatePdfFile(file: { size: number }): string | null
```

Tham số là `{ size: number }` chứ không phải `File`: Node 20+ có `File` toàn cục, nhưng bắt test dựng một `File` thật chỉ để đọc một con số là vô ích. Cấu trúc tối thiểu → truyền `File` vào vẫn khớp kiểu. Thông báo phải nói **cả hai con số** ("File nặng 620 MB, tối đa 500 MB") — "file quá lớn" không cho GV biết phải làm gì.

### `src/lib/pdf-cutter/cut-pdf-pages.ts`

```ts
export class PdfCutError extends Error {}

export async function readPdfPageCount(bytes: Uint8Array): Promise<number>

export async function cutPdfPages(
  bytes: Uint8Array, start: number, end: number,
): Promise<{ bytes: Uint8Array; pageCount: number }>   // pageCount = số trang FILE GỐC

export function buildCutFileName(originalName: string, start: number, end: number): string
```

- `start`/`end`: 1-indexed, **inclusive**. Kiểm `Number.isInteger` cả hai → `1 <= start <= end <= pageCount` → sai thì ném `PdfCutError` kèm **số trang thật** ("File có 320 trang, không có trang 400").
- Thân hàm: `PDFDocument.load(bytes)` → `PDFDocument.create()` → `copyPages(src, range)` → `addPage` từng trang → `save()`.
- File hỏng / không phải PDF → bọc lỗi thô của pdf-lib thành `PdfCutError` với câu dễ hiểu. Lỗi thô của thư viện không được ra tới UI.
- PDF có mật khẩu → `load` ném; **KHÔNG bật `ignoreEncryption`** (mở khoá file người khác không phải việc của công cụ này). Phân biệt được thì cho một câu riêng.
- `buildCutFileName`: bỏ đuôi `.pdf` không phân biệt hoa/thường → thay ký tự không an toàn (`/ \ : * ? " < > |` + ký tự điều khiển) bằng `-` → ghép `_p{start}-{end}.pdf`. Rỗng sau khi dọn → `tai-lieu`.

### `scripts/verify-pdf-cutter.ts`

Khuôn y hệt `verify-browser-audio-cut.ts`: `const h = makeHarness()`, `const check = h.want`, kết bằng `check(harnessCountsFailures(), ...)` rồi `process.exit(h.summary('lõi cắt PDF đúng'))`. Fixture: helper cục bộ `buildFixturePdf(pages = 20)` trả `Uint8Array`, trang thứ `i` cỡ `[200 + i, 400]`.

### `package.json`

- `dependencies`: `pdf-lib` (**không** devDependencies — code này chạy trong browser)
- Khoá script mới `"verify:pdf-cutter": "tsx scripts/verify-pdf-cutter.ts"`, đặt giữa `verify:offline` và `verify:practice-fn` (khối này xếp theo bảng chữ cái)
- Chèn `&& npm run verify:pdf-cutter` ngay **sau** `verify:browser-audio-cut` trong CẢ `verify:offline` lẫn `verify:all` — cùng họ "công cụ cắt file phía client"

## Architecture

```
Uint8Array ─ readPdfPageCount ──> number            (parse #1 — chỉ để hiện tổng số trang)
Uint8Array ─ cutPdfPages ───────> Uint8Array mới    (parse #2 — load → create → copyPages → save)
                │
                └─ PdfCutError: range sai · file hỏng · file có mật khẩu

{ size } ── validatePdfFile ────> string | null     (chặn TRƯỚC khi đọc bytes)
```

`src/lib/pdf-cutter/**` **không được import** từ `src/features/**`, `src/routes/**`, hay `@supabase/*`. Nó là lớp dưới cùng — mọi thứ chảy vào, không có gì chảy ngược ra.

## Related Code Files

**Tạo:**
- `src/lib/pdf-cutter/validate-pdf-file.ts`
- `src/lib/pdf-cutter/cut-pdf-pages.ts`
- `scripts/verify-pdf-cutter.ts`

**Sửa:**
- `package.json` — dependency `pdf-lib`; 1 script mới; nối vào `verify:offline` + `verify:all`
- `.gitignore` — `*.pdf` trong khối "Nội dung đề — NEVER commit"

**KHÔNG đụng:** `supabase/**`, `src/features/**`, `src/routes/**`, `vite.config.ts`.

## Implementation Steps

1. `npm install pdf-lib` — xác nhận nó rơi vào `dependencies`, không phải `devDependencies`
2. `.gitignore`: thêm `*.pdf` ngay dưới `*.xlsm`, kèm comment một dòng (`# Sách scan — nguồn để cắt trang`)
3. `validate-pdf-file.ts` — `MAX_PDF_BYTES` + hàm, doc-comment nói vì sao kiểm size trước bytes
4. `cut-pdf-pages.ts` — `PdfCutError`, `readPdfPageCount`, `cutPdfPages`, `buildCutFileName`
5. `scripts/verify-pdf-cutter.ts` — `buildFixturePdf` + các nhóm phép thử ở Success Criteria
6. `package.json` — script + chèn vào hai chuỗi
7. `npm run verify:pdf-cutter` → `npm run typecheck` → `npm run lint` → `npm run verify:offline`

Bước 7 chạy cả `verify:offline` **có chủ ý**: chèn vào chuỗi `&&` là chỗ dễ làm đứt cả dây mà không ai thấy tới lần chạy sau.

## Todo List

- [x] `npm install pdf-lib` vào `dependencies`
- [x] `.gitignore` chặn `*.pdf`
- [x] `validate-pdf-file.ts` — nhận `{ size }`, KHÔNG nhận bytes; thông báo có cả hai con số
- [x] `cut-pdf-pages.ts` — `PdfCutError`, 1-indexed inclusive, quy đổi 0-based ở đúng một chỗ
- [x] KHÔNG bật `ignoreEncryption`
- [x] `buildCutFileName` — bỏ đuôi, dọn ký tự, fallback `tai-lieu`
- [x] `scripts/verify-pdf-cutter.ts` — fixture đánh dấu bằng **chiều rộng trang**
- [x] Suite gọi `harnessCountsFailures()`
- [x] `package.json` — script + `verify:offline` + `verify:all`
- [x] Không file nào trong `src/lib/pdf-cutter/**` import React, DOM, hay Supabase

## Success Criteria

Trong `npm run verify:pdf-cutter`:

- [x] Fixture 20 trang dựng được trong Node, **không đọc file nào từ đĩa**
- [x] `readPdfPageCount` trả đúng `20`
- [x] Cắt `[5,8]` → 4 trang, chiều rộng **205, 206, 207, 208 theo đúng thứ tự**
- [x] Cắt `[1,1]` → 1 trang rộng 201 (biên dưới, bắt off-by-one)
- [x] Cắt `[20,20]` → 1 trang rộng 220 · cắt `[1,20]` → 20 trang (biên trên)
- [x] Bytes kết quả `PDFDocument.load` lại được → là PDF hợp lệ, không phải byte rác
- [x] `[0,5]` · `[5,21]` · `[8,5]` · `[1.5,3]` → đều ném `PdfCutError`, thông báo có số trang thật
- [x] Bytes không phải PDF → `PdfCutError` (không phải lỗi thô của pdf-lib)
- [x] `validatePdfFile({ size: MAX_PDF_BYTES + 1 })` → chuỗi có cả hai con số; `{ size: 10 MB }` → `null`
- [x] `buildCutFileName('Sách TOEIC.PDF', 5, 8)` → `Sách TOEIC_p5-8.pdf`; tên chứa `/` bị dọn; tên rỗng → `tai-lieu_p1-2.pdf`
- [x] `harnessCountsFailures()` PASS
- [x] `npm run typecheck` · `npm run lint` · `npm run verify:offline` xanh nguyên

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Test chỉ đếm trang → cắt nhầm đoạn vẫn xanh | Fixture đánh dấu bằng chiều rộng; assert cả thứ tự |
| Off-by-one giữa 1-indexed và 0-based | Phép thử biên `[1,1]`, `[20,20]`, `[1,20]` |
| Giả định "pdf-lib chạy trong Node" sai | Bước 5 chạy thật — sai thì lộ ở phase này, chưa dính UI |
| Lỗi thô của thư viện ra tới GV | Mọi lối vào bọc thành `PdfCutError` với câu tiếng Việt |
| File PDF sách thật lọt vào git | `.gitignore` ở bước 2, trước khi có lý do đặt file PDF cạnh repo |
| Chèn sai chuỗi `&&` làm đứt `verify:offline` | Bước 7 chạy lại cả chuỗi |
| pdf-lib phình bundle trang thi | Chỉ `src/lib/pdf-cutter` import nó, và chỉ subtree `/teacher` dùng — đo ở phase 02 |

## Security Considerations

- Lib thuần **không có đường ra mạng nào**: không `fetch`, không `@supabase/*`, không `import.meta.env`. Đó là thứ làm lời hứa "không request nào rời trình duyệt" kiểm được bằng **đọc code**, không chỉ bằng DevTools.
- Không log nội dung PDF ra console kể cả lúc lỗi — thông báo chỉ nói số trang và kích thước.
- `.gitignore` `*.pdf`: NEVER #6 mở rộng theo **loại nội dung**, không theo danh sách đuôi file đã lỡ liệt kê sẵn.
- Không `ignoreEncryption` — công cụ không được biến thành cái gỡ khoá PDF.

## Next Steps

Phase 02 bọc hai hàm này bằng File API + Blob + download, và gắn vào subtree `/teacher`.
