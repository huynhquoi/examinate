# Phase 03 — UI "Cập nhật từ Excel" trên trang sửa đề

## Context Links
- [plan.md](plan.md) · [phase-02](phase-02-server-khop-diff-chan-nham-de.md) §Requirements (hợp đồng HTTP + `XlsxPreview`)
- Trang: `src/routes/teacher/edit-exam.tsx`, `src/features/teacher/edit/use-exam-editor.ts` (drafts, `staleTime: Infinity`,
  key `['exam-edit', examId]`), `edit-api.ts` (`unwrap` + `withFunctionRegion`)
- Khuôn mẫu: `src/features/teacher/import/use-exam-import.ts` (chọn file → tự đọc, `useSubmitGuard`, invalidate),
  `import-api.ts` (`functions.invoke` với `FormData`), `components/import-issue-list.tsx`,
  `components/import-summary-table.tsx`, `src/features/teacher/components/exam-visibility-toggle.tsx` (lời cảnh báo hệ quả)

## Overview
- Priority: P2. Status: done (code + checklist tay xong sau fix review). Effort: 4h. Phụ thuộc: hợp đồng ở phase 02 (code UI được ngay khi chốt hợp đồng; test tay
  cần phase 02 chạy trên local).
- Thêm thẻ "Cập nhật nội dung từ Excel" (mặc định thu gọn) vào trang sửa đề: chọn file → server xem trước → đọc cảnh báo →
  xác nhận → ghi → trang tải lại nội dung mới.

## Key Insights
- Client KHÔNG parse, KHÔNG kiểm cấu trúc, KHÔNG tính diff. Client chỉ gửi `File` (2 lần: preview, rồi apply kèm `diffHash`)
  và hiển thị kết quả. Nguồn sự thật nằm ở server (plan trục 2).
- **Drafts cũ là cái bẫy chính:** `groupView` ưu tiên draft hơn dữ liệu server, và query không tự refetch. Sau khi apply
  mà không xoá draft, thẻ nhóm sẽ hiện nội dung CŨ ở dạng "chưa lưu", và bấm Lưu là ghi đè ngược. Vì vậy:
  - khi còn nhóm dirty (`dirtyGroupIds.length > 0`) hoặc đang lưu → khoá thẻ cập nhật, kèm lời nhắc
  - sau khi apply thành công → `discardAllDrafts()`, xoá `savedGroupIds`, rồi `invalidateQueries(['exam-edit', examId])`
    (invalidate vẫn refetch query đang hiển thị dù `staleTime: Infinity`)
- TanStack Query được dùng trong `/teacher` (CLAUDE.md §7), nhưng KISS theo khuôn import: `useState` + `useSubmitGuard` +
  `useQueryClient` để invalidate, không cần `useMutation`.
- Đổi file khi đang xem trước → bỏ kết quả cũ. Bỏ cả phản hồi preview đến muộn của file trước (bộ đếm request trong
  `useRef`), để không ghi theo preview của file khác. Dù vậy server vẫn có `diffHash` chặn lớp cuối.
- Cảnh báo phải nói rõ HỆ QUẢ (giống `exam-visibility-toggle.tsx`), không chỉ "có thay đổi". Có cảnh báo (đổi đáp án /
  transcript / xoá trắng) → phải tick "Tôi đã đọc cảnh báo" thì nút ghi mới bật. Không có cảnh báo (chỉ đổi giải thích) →
  không bắt tick.
- `ImportIssueList` đang cứng tiêu đề "lỗi — chưa nhập được" → thêm prop `title?`. Mặc định giữ nguyên chữ cũ.

## Requirements
**Hành vi**
1. Thẻ thu gọn: nút "Cập nhật từ Excel…". Mở ra thấy đoạn hướng dẫn ngắn:
   "Dùng đúng mẫu nhập đề (sheet Groups + Questions). Ghi đè câu hỏi, đáp án A–D, đáp án đúng, giải thích, passage,
   transcript. KHÔNG đổi audio/ảnh (cột audio_file/image_file bị bỏ qua), mẫu đục lỗ, hay cấu trúc đề. Lượt làm cũ của học
   viên giữ nguyên điểm."
2. `<input type="file" accept=".xlsx">` → tự xem trước. Trạng thái: `Đang đọc và so với đề…` / `Đang ghi…`.
3. Kết quả xem trước:
   - `ok: false` → `ImportIssueList` với tiêu đề "{n} lỗi — chưa cập nhật được" (Excel dòng X + nội dung).
   - `guard.blocked` → khung đỏ: "File này khác {pct}% nội dung tiếng Anh của đề ({changed}/{compared} ô, ngưỡng 10%) —
     gần như chắc chắn là file của ĐỀ KHÁC. Không cập nhật được. Cần sửa nhiều nội dung tiếng Anh thì sửa từng nhóm bên
     dưới." Không có nút ghi.
   - `totals` 0/0 → "File khớp đề — không có gì thay đổi."
   - Còn lại → bảng đếm (hàng: Giải thích · Câu hỏi · Đáp án A–D · Đáp án đúng · Passage · Transcript; cột: Đổi · Xoá
     trắng), kèm dòng "Nội dung tiếng Anh khác: X/Y ô (Z%)". Sau đó tới tối đa 3 ví dụ giải thích trước/sau
     (`whitespace-pre-line`), danh sách mọi thay đổi nội dung khác (nhãn, trường, trước → sau, "… và N thay đổi nữa"), rồi
     các khung cảnh báo.
4. Cảnh báo (vàng, mỗi loại một khung, chỉ hiện khi có):
   - **Đổi đáp án đúng:** liệt kê "Câu N: B → C". "Đề có {submittedAttempts} lượt luyện tập đã nộp: giữ nguyên điểm và
     Đúng/Sai cũ, KHÔNG chấm lại. Màn xem lại của các lượt đó sẽ hiện đáp án MỚI bên cạnh kết quả chấm CŨ."
   - **Đổi transcript:** liệt kê từng nhóm kèm hệ quả theo `effect`: `auto` "ô đục tự động sẽ đổi theo bản mới";
     `template-drift` "mẫu đục bạn đã đánh dấu KHÔNG đổi theo — học viên luyện nghe vẫn thấy bản cũ, sửa tay ở thẻ nhóm";
     `template-kept` "mẫu đục vẫn khớp"; `removed` "nhóm sẽ biến khỏi luyện nghe điền từ". Thêm dòng chung: "Lịch sử
     luyện nghe đã nộp không đổi."
   - **Xoá trắng:** "{n} giải thích / {m} transcript … sẽ bị XOÁ vì ô trong Excel để trống."
5. Ô tick (khi có cảnh báo) + nút "Ghi đè {questions} câu, {groups} nhóm" (khoá khi `guard.pending`).
6. Apply xong → khung xanh "Đã cập nhật {n} câu, {m} nhóm.", xoá file và preview, gọi `onApplied()`. Lỗi → hiện
   `message` của server. Gặp 409 (`stale_preview`) thì xoá preview, buộc xem trước lại.
7. Còn nhóm chưa lưu → thẻ bị khoá: "Lưu hoặc huỷ {n} nhóm đang sửa trước khi cập nhật từ Excel."

**Phi chức năng:** mỗi file < 200 dòng. Không comment đầu file. Chữ hiển thị tiếng Việt. Dùng `Button`, `Badge`, màu
`destructive`/amber như các khung cảnh báo sẵn có. Không thêm thư viện.

## Architecture
```
edit-exam.tsx ── useExamEditor (drafts, dirtyGroupIds, save) ──┐
     └─ <XlsxUpdatePanel examId dirtyCount busy onApplied>      │ onApplied: discardAllDrafts + reset saved + invalidate
          └─ useXlsxUpdate(examId, onApplied)                   │
               pick(file) ─▶ previewXlsxUpdate(examId, file) ─FormData─▶ edit-exam?action=xlsx-preview
               apply()    ─▶ applyXlsxUpdate(examId, file, diffHash) ─▶ edit-exam?action=xlsx-apply
          ├─ ImportIssueList (title)          ← ok:false
          ├─ XlsxUpdatePreview (bảng đếm, ví dụ, danh sách thay đổi)
          └─ XlsxUpdateWarnings (đáp án / transcript / xoá trắng) + ô tick + nút ghi
```

## Related Code Files
**Tạo**
- `src/features/teacher/edit/xlsx-update-types.ts` — bản sao type client của `XlsxPreview`, `XlsxIssueResult`,
  `XlsxApplyResult`
- `src/features/teacher/edit/xlsx-update-api.ts` — `previewXlsxUpdate(examId, file)`, `applyXlsxUpdate(examId, file,
  diffHash)` (FormData + `unwrap` + `withFunctionRegion`)
- `src/features/teacher/edit/use-xlsx-update.ts` — state file/preview/busy/error/ack/applied, chặn phản hồi đến muộn, guard
- `src/features/teacher/edit/components/xlsx-update-panel.tsx` — thẻ thu gọn, hướng dẫn, chọn file, trạng thái, nút ghi
- `src/features/teacher/edit/components/xlsx-update-preview.tsx` — dòng guard, bảng đếm, ví dụ giải thích, danh sách
  thay đổi
- `src/features/teacher/edit/components/xlsx-update-warnings.tsx` — 3 khung cảnh báo + ô tick

**Sửa**
- `src/features/teacher/edit/use-exam-editor.ts` — thêm `discardAllDrafts()` (`setDrafts(new Map())`)
- `src/routes/teacher/edit-exam.tsx` — gắn panel dưới hàng hiện/ẩn + tag; truyền `dirtyCount`, `busy={save.isPending}`,
  `onApplied` (gọi `discardAllDrafts`, `setSavedGroupIds(new Set())`, invalidate)
- `src/features/teacher/import/components/import-issue-list.tsx` — prop `title?` (mặc định giữ chữ cũ)

## Implementation Steps
1. Viết types theo hợp đồng phase 02. Thêm 2 hàm API: `FormData` gồm `examId`, `file` (+ `diffHash`), gọi qua
   `supabase.functions.invoke(withFunctionRegion('edit-exam?action=xlsx-preview'), { body: form })`.
2. Hook `use-xlsx-update.ts`: `pick(file)` tăng `requestRef`, gọi preview, bỏ kết quả nếu `requestRef` đã đổi. `apply()`
   chạy trong `guard.run`. Lỗi chứa 409 → xoá preview. Thành công → `onApplied()`, rồi reset. Bất kỳ preview nào đổi →
   `ack = false`.
3. Hai component hiển thị (`xlsx-update-preview`, `xlsx-update-warnings`) chỉ nhận props, không gọi API. Hàm phụ trợ
   `hasWarnings(preview)` để chung với nút ghi.
4. Panel + gắn vào trang. `discardAllDrafts` trong `use-exam-editor.ts`. Thêm prop `title` cho `ImportIssueList`.
5. `npm run typecheck && npm run lint && npm run build`. Chạy `npm run verify:student-bundle` (bundle học viên không kéo
   module edit) và `verify:edit-dirty-state`.
6. Test tay trên local (`npm run dev` + `npx supabase functions serve`) bằng file sinh từ fixture hoặc gói đề có sẵn trong
   `~/Downloads` (KHÔNG copy vào repo): đủ các mục 1–9 của checklist ở phase 04 phần UI.
7. Commit `feat: cập nhật nội dung đề từ excel ở trang sửa đề`. KHÔNG trailer `Co-Authored-By`.

## Todo List
- [x] `xlsx-update-types.ts` + `xlsx-update-api.ts`
- [x] `use-xlsx-update.ts` (chặn phản hồi muộn, ack, 409)
- [x] `xlsx-update-preview.tsx` + `xlsx-update-warnings.tsx`
- [x] `xlsx-update-panel.tsx` + gắn vào `edit-exam.tsx` + `discardAllDrafts`
- [x] `ImportIssueList` prop `title`
- [x] typecheck / lint / `verify:offline` / `verify:student-bundle` (build chạy trong `verify:student-bundle`, xanh trong `verify:all` trước fix review)
- [x] Test tay trên trình duyệt đủ checklist phase 04 (đạt 1–12 sau fix review: API + Puppeteer; gồm cảnh báo amber sau ghi, "Lưu nhóm này" mở khoá, nhóm hiện nội dung mới không F5)

## Success Criteria
- Typecheck, lint, build và `verify:student-bundle` đều xanh.
- Local: file chỉ đổi giải thích → không bắt tick, ghi xong thì thẻ nhóm hiện giải thích mới mà không cần F5, không nhóm
  nào ở trạng thái "chưa lưu".
- Có nhóm dirty → thẻ khoá. Đổi file giữa chừng → preview cũ biến mất. Đổi đáp án → bắt tick mới ghi được.
- File của đề khác → khung đỏ, không có nút ghi. Lệch cấu trúc → danh sách lỗi có số dòng Excel.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Draft cũ ghi đè ngược nội dung vừa cập nhật | TB / Cao | Khoá thẻ khi còn dirty; `discardAllDrafts` + invalidate sau apply; test tay |
| Preview của file A dùng để ghi file B | Thấp / Cao | Bỏ preview khi đổi file; bộ đếm request; server `diffHash` → 409 |
| GV lướt qua cảnh báo đổi đáp án | TB / TB | Cảnh báo nói rõ hệ quả + con số lượt đã nộp; ô tick bắt buộc |
| Preview dài làm rối trang | Thấp / Thấp | Thẻ thu gọn; đoạn trích ≤ 240 ký tự; danh sách ≤ 120 + "… N nữa" |

## Security Considerations
- Route `/teacher/*` có sẵn `require-auth`. Function vẫn kiểm JWT + chủ đề → UI không phải lớp bảo vệ.
- Không lưu file hay preview vào `localStorage`. Đoạn trích chỉ sống trong state của trang GV.
- Không đụng bundle học viên (`verify:student-bundle`).

## Rollback
- `vercel rollback` về bản trước. Function mới chịu được frontend cũ (action mới chỉ không ai gọi). Không lan sang dữ liệu.

## Next Steps
- Phase 04: docs, checklist tay đầy đủ, runbook deploy, chạy hàng loạt 30 đề.

## Kết quả
- Xong code UI. Typecheck, lint (0 lỗi), verify:offline, verify:student-bundle xanh. Chưa test tay trên trình duyệt.
- Thêm `xlsx-update-has-warnings.ts` (tách khỏi component để tránh cảnh báo fast-refresh). 409 từ apply -> `StalePreviewError` (xoá preview).
- Chưa commit.
- Sau review: thêm retry, reset input khi chọn lại file, nút "Xem trước lại". Puppeteer 17/17 chạy TRƯỚC các sửa này, chưa chạy lại.
- Đã đóng (checklist phase 04, phần UI): mục 2 trang học viên GV không đổi; mục 6, 7 cảnh báo đúng; mục 9 khoá/mở khoá và nội dung nhóm hiện ngay sau ghi.
