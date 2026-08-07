# Phase 02 — UI, route, nav

**Ưu tiên:** Cao · **Trạng thái:** ✅ xong · **Effort:** M · **Phụ thuộc:** 01

Hook bọc lõi thuần bằng File/Blob/download, một panel, một trang mỏng, một dòng route, một mục nav.

## Context

- [plan.md](plan.md) · [phase 01](phase-01-loi-cat-pdf-va-verify-script.md)
- Mẫu hook: `src/features/teacher/import/audio-cut/use-tape-cutter.ts` — state machine dạng union + `useRef` giữ dữ liệu nặng
- Mẫu panel: `src/features/teacher/import/components/tape-cutter-panel.tsx`
- Mẫu trang mỏng + class thông báo: `src/routes/teacher/scores.tsx` (`mx-auto w-full max-w-5xl space-y-4`, lỗi = `bg-destructive/10 text-destructive rounded-lg p-3 text-sm`)
- Phải sửa: `src/routes/teacher/teacher-app.tsx:68-75` (khối route trong `RequireAuth`) · `src/routes/teacher/teacher-shell.tsx:11-15` (mảng `NAV` + doc-comment "Ba mục nav")
- Phải đọc, KHÔNG sửa: `vite.config.ts:135-154` — ghi chú vì sao **không** thêm `manualChunks`

## Key Insights

**Route nằm TRONG `RequireAuth` + `TeacherShell` — không ngoại lệ cho công cụ.** NEVER #8: mọi route phải có auth (GV) hoặc token (HS). Công cụ này chỉ xử lý file trên máy GV nên "không có gì để lộ" nghe hợp lý — nhưng một route `/teacher/*` nằm ngoài `RequireAuth` là một **tiền lệ**, và tiền lệ là thứ phiên sau sao chép sang chỗ có thứ để lộ.

**pdf-lib rơi vào chunk nào — và vì sao không phải làm gì thêm.** `src/app.tsx:48` đã `lazy(() => import('./routes/teacher/teacher-app'))`, nên mọi thứ subtree `/teacher` import tĩnh đều nằm trong chunk `teacher-app` — chunk chỉ tới được qua import ĐỘNG. Học sinh không tải hộ. **Đừng thêm `manualChunks` cho pdf-lib**: `vite.config.ts:135-154` ghi lại đúng cái bẫy đó — tách thủ công buộc Rollup neo chunk vào entry, tức đạt kết quả NGƯỢC với ý định. `React.lazy` một mình là đủ.

**Giá phải trả có thật, và chấp nhận có ý thức:** pdf-lib (~400 kB đã minify) nằm chung chunk `teacher-app`, nên GV vào Bảng điểm cũng tải nó. Chấp nhận ở bản đầu — một GV, mạng nhà, tải một lần rồi cache. Lối ra nếu thấy chậm: `lazy()` riêng route này trong `teacher-app.tsx`, một dòng, không đổi gì khác. Đừng làm trước khi đo.

**Cắt là công việc ĐỒNG BỘ chặn UI thread.** `pdf-lib` bọc Promise quanh code đồng bộ, nên spinner sẽ **đứng hình chứ không quay**. Hai hệ quả bắt buộc: (a) sau khi `setState('cutting')` phải **nhả một nhịp** (`await new Promise(r => setTimeout(r, 0))`) trước khi gọi hàm cắt — bằng không React chưa kịp vẽ trạng thái mới thì tab đã đơ, GV thấy nút không phản ứng và bấm tiếp; (b) banner "giữ tab mở" hiện **cùng lúc**, không phải sau.

**Lỗi là một TRƯỜNG RIÊNG, không phải một `kind` của state machine.** Gõ nhầm khoảng trang là chuyện thường. Nếu lỗi cũng là một trạng thái thì `pageCount` biến mất theo, và GV phải chọn lại file 300MB chỉ vì gõ `400` thay vì `40`. Giữ `error: string | null` song song với `state`.

**Bytes gốc nằm trong `useRef`, không trong `useState`.** 500MB trong state nghĩa là mỗi re-render kéo theo một tham chiếu sống, và không có gì để render ra từ nó. `reset()` gán `null` để nhả RAM — cùng tinh thần `LoadedTape` của `use-tape-cutter.ts`.

**Không dùng TanStack Query ở đây — và không phải vì §7.** §7 cấm nó ở đường THI. Ở đây lý do khác hẳn: **không tồn tại server state nào để cache** — không có request nào cả. Ghi rõ trong doc-comment để phiên sau không "chuẩn hoá" bằng `useMutation`.

**`URL.revokeObjectURL` gọi ngay sau `click()` sẽ huỷ mất lượt tải xuống** ở một số trình duyệt. Revoke trong `setTimeout(..., 1000)`.

## Requirements

### `src/features/teacher/tools/pdf-cutter/use-pdf-cutter.ts`

```ts
type PdfCutterState =
  | { kind: 'idle' }
  | { kind: 'loading' }                                    // đang đọc file + đếm trang
  | { kind: 'ready';   fileName: string; pageCount: number }
  | { kind: 'cutting'; fileName: string; pageCount: number }

export type PdfCutter = {
  state: PdfCutterState
  error: string | null           // TÁCH khỏi state — xem Key Insights
  loadFile: (file: File) => Promise<void>
  cutAndDownload: (start: number, end: number) => Promise<void>
  reset: () => void
}
```

- `loadFile`: `validatePdfFile(file)` → có chuỗi thì set `error`, **không đọc bytes**, state giữ nguyên `idle`. Hợp lệ → `loading` → `file.arrayBuffer()` → `readPdfPageCount` → `ready`, bytes vào `useRef`.
- `cutAndDownload`: chỉ chạy khi `ready` → xoá `error` → `cutting` → **nhả một nhịp** → `cutPdfPages` → `new Blob([bytes], { type: 'application/pdf' })` → `<a download={buildCutFileName(fileName, start, end)}>` → `click()` → revoke sau 1s → về `ready`.
- Bắt lỗi: `PdfCutError` → `error = e.message`. Lỗi khác (OOM, `RangeError`) → câu chung *"Không đủ bộ nhớ để cắt file này. Thử một khoảng trang nhỏ hơn."*
- `reset()`: `bytesRef.current = null`, `error = null`, về `idle`.

### `src/features/teacher/tools/pdf-cutter/pdf-cutter-panel.tsx`

- `<input type="file" accept=".pdf,application/pdf">` — **luôn hiện**, kể cả khi đang có lỗi (chọn file khác phải là đường thoát sẵn có)
- Sau khi `ready`: dòng `«tên file» — Tổng {pageCount} trang`
- Hai `<input type="number" min={1} max={pageCount}>`: "Từ trang" / "Đến trang"
- Nút **"Cắt & tải xuống"** — disabled khi không `ready`, hoặc range trống/không hợp lệ, hoặc đang `cutting`
- Kiểm range phía UI **chỉ để làm mờ nút và báo sớm**; `cutPdfPages` vẫn tự kiểm lại (lib thuần không tin caller)
- Khi `cutting`: banner *"Đang cắt — giữ tab mở. File lớn có thể mất một lúc và trang sẽ đứng hình."*
- Một dòng chỉ dẫn cố định: *"Số trang tính theo trình xem PDF (kể cả bìa), không phải số in trên giấy."* — đây là cách rẻ nhất giảm rủi ro cắt lệch mà brainstorm đã nêu
- Lỗi: khuôn `bg-destructive/10 text-destructive rounded-lg p-3 text-sm`

### `src/routes/teacher/tools-pdf-cutter.tsx`

Export **named** `TeacherToolsPdfCutter` (đúng khuôn `TeacherScores`, `TeacherStudents`). Nội dung: tiêu đề "Cắt trang PDF", một câu mô tả (*"File không rời máy bạn — mọi thứ chạy trong trình duyệt."*), rồi `<PdfCutterPanel />`. Khung `mx-auto w-full max-w-3xl space-y-4`.

### Hai chỗ chỉnh nhỏ

- `teacher-app.tsx`: thêm import + `<Route path="tools/pdf-cutter" element={<TeacherToolsPdfCutter />} />` ngay sau route `scores`, **trong** khối `RequireAuth`
- `teacher-shell.tsx`: thêm `{ to: '/teacher/tools/pdf-cutter', label: 'Công cụ' }` vào cuối `NAV`, và sửa doc-comment "Ba mục nav — …" thành bốn. Comment nói sai là nợ, không phải chi tiết vụn.

## Architecture

```
PdfCutterPanel ──loadFile(File)──> use-pdf-cutter ──validatePdfFile──> chặn sớm (không đọc bytes)
                                        │
                                        ├─ file.arrayBuffer() ─> bytesRef (useRef, không state)
                                        ├─ readPdfPageCount ──> pageCount ─> hiện "Tổng N trang"
                                        └─ cutAndDownload ────> cutPdfPages ─> Blob ─> <a download> ─> revoke(1s)
```

Một chiều: panel gọi hook, hook gọi lib thuần. Lib thuần không biết gì về React. Không có đường nào đi ra ngoài trình duyệt.

## Related Code Files

**Tạo:**
- `src/features/teacher/tools/pdf-cutter/use-pdf-cutter.ts`
- `src/features/teacher/tools/pdf-cutter/pdf-cutter-panel.tsx`
- `src/routes/teacher/tools-pdf-cutter.tsx`

**Sửa:**
- `src/routes/teacher/teacher-app.tsx` — 1 import + 1 `<Route>`
- `src/routes/teacher/teacher-shell.tsx` — 1 phần tử `NAV` + doc-comment

**KHÔNG đụng:** `vite.config.ts`, `src/app.tsx`, `src/lib/pdf-cutter/**` (phase 01 đã chốt), mọi route/feature của học sinh.

## Implementation Steps

1. `use-pdf-cutter.ts` — state machine + `error` riêng + `bytesRef`; doc-comment nói vì sao không TanStack Query và vì sao phải nhả nhịp trước khi cắt
2. `pdf-cutter-panel.tsx` — input file → tổng trang → hai ô số → nút → banner → lỗi
3. `tools-pdf-cutter.tsx` — trang mỏng
4. `teacher-app.tsx` — đăng ký route trong `RequireAuth`
5. `teacher-shell.tsx` — mục nav thứ tư + sửa comment
6. `npm run typecheck` → `npm run lint`
7. `npm run verify:student-bundle` (tự chạy `npm run build`) — chứng minh chunk entry không kéo theo code GV

## Todo List

- [x] `use-pdf-cutter.ts` — union state, `error` là trường RIÊNG
- [x] Bytes trong `useRef`; `reset()` gán `null`
- [x] Nhả một nhịp sau khi vào `cutting`, trước khi gọi `cutPdfPages`
- [x] Revoke object URL sau `setTimeout(1000)`, không gọi ngay
- [x] Lỗi ngoài `PdfCutError` → câu "thử khoảng trang nhỏ hơn"
- [x] Panel: input file luôn hiện; nút disabled khi `cutting`
- [x] Panel: banner "giữ tab mở" + dòng chỉ dẫn số trang theo trình xem PDF
- [x] Route **trong** `RequireAuth` + `TeacherShell`
- [x] `NAV` có mục "Công cụ"; doc-comment sửa "Ba" → "Bốn"
- [x] **KHÔNG** thêm `manualChunks` cho pdf-lib vào `vite.config.ts`
- [x] **KHÔNG** có TODO/placeholder/prop nào cho Piece B (Gemini)
- [x] Mỗi file dưới 200 dòng

## Success Criteria

- [x] `npm run typecheck` xanh · `npm run lint` xanh
- [x] `npm run verify:student-bundle` xanh (không hồi quy bundle trang thi)
- [x] Nav GV hiện 4 mục; bấm "Công cụ" vào đúng `/teacher/tools/pdf-cutter`
- [x] Cửa sổ ẩn danh mở thẳng URL đó → bị đá về `/teacher/login`
- [x] `grep -rn "pdf-lib" src/` chỉ ra kết quả trong `src/lib/pdf-cutter/**`
- [x] `grep -rn "gemini\|Gemini" src/` → rỗng
- [x] Chọn một PDF nhỏ → hiện đúng "Tổng N trang"; gõ range sai → báo lỗi mà **`pageCount` không mất**, sửa số rồi cắt được ngay
- [x] Không file nào trong ba file mới vượt 200 dòng

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| pdf-lib lọt vào bundle trang thi | Chỉ import từ `src/lib/pdf-cutter`, chỉ subtree `/teacher` dùng; `verify:student-bundle` ở bước 7 |
| Ai đó thêm `manualChunks` "cho gọn" | `vite.config.ts:135-154` đã ghi lại bẫy; Todo có dòng cấm rõ |
| Tab đơ → GV bấm lại nhiều lần → cắt chồng | Nút disabled khi `cutting` + nhả nhịp để trạng thái kịp vẽ |
| Bytes trong state → RAM gấp đôi, re-render nặng | `useRef`; `reset()` nhả |
| Revoke URL quá sớm → tải xuống hỏng im lặng | Revoke sau 1s |
| File sát 500MB đẩy tab OOM | Catch → "thử khoảng nhỏ hơn". Không chặn được từ code (brainstorm đã ghi) |
| Lỗi làm mất `pageCount` → GV phải nạp lại file lớn | `error` tách khỏi state machine |
| Route quên `RequireAuth` | Đặt trong đúng khối `<Route element={<RequireAuth>...}>` sẵn có; có phép thử ẩn danh |

## Security Considerations

- Route **trong `RequireAuth`** — NEVER #8, không ngoại lệ cho công cụ.
- Hook và panel **không import client Supabase, không `fetch`, không `sendBeacon`, không `<form action>`**. Không tồn tại đường nào để file đi ra ngoài.
- CSP ở `vite.config.ts` (`connect-src 'self' <origin Supabase>`) là lớp chặn thứ hai: kể cả một dependency bị chiếm cũng không POST nội dung PDF đi đâu khác được.
- Ghi nhớ cho tương lai: chuyển sang **Web Worker dạng blob** sẽ cần thêm `worker-src blob:` vào CSP — hiện KHÔNG có. Thêm một lý do nữa để chưa làm Worker ở bản này.
- Không log tên file hay nội dung PDF ra console.

## Next Steps

Phase 03 chạy toàn bộ suite tự động, test tay với sách scan thật, xác nhận DevTools Network trống, rồi cập nhật `CLAUDE.md`.
