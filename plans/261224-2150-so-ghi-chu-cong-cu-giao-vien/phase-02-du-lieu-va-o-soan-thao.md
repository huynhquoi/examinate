# Phase 02 — Dữ liệu và ô soạn thảo

Ưu tiên P2 · 5h · completed · cần phase 01 · [plan](plan.md)

## Tổng quan

Lớp đọc/ghi ghi chú và ô soạn thảo có định dạng, chưa gắn vào màn hình. Tất cả nằm trong `src/features/annotate/notebook/`, chỉ được import động.

## Yêu cầu

- Định dạng: đậm, nghiêng, gạch chân, danh sách chấm, danh sách số, tô màu (một màu). Phím tắt Ctrl/Cmd+B/I/U.
- Tự lưu: 800 ms sau lần gõ cuối; lưu ngay khi đổi câu, đổi tab, đóng sổ, gỡ component.
- Nội dung rỗng → xoá hàng.
- Trạng thái lưu: đang lưu / đã lưu / lỗi (giữ nội dung, có nút thử lại).

## File

- Sửa `package.json`: thêm `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-highlight`, `@tiptap/extension-placeholder` (kiểm bản hiện hành bằng `tkm:search-docs`; StarterKit v3 đã gồm Underline, v2 thì thêm `@tiptap/extension-underline`).
- Tạo `src/features/annotate/notebook/notebook-types.ts` — `NoteRow { questionId, part, questionNo, content, updatedAt }`
- Tạo `.../notebook-api.ts` — `listExamNotes(examId)`, `saveNote(questionId, content)` (upsert `onConflict: 'user_id,question_id'`), `deleteNote(questionId)`; dùng `supabase` từ `src/lib/supabase-client.ts`
- Tạo `.../use-exam-notes.ts` — nạp ghi chú của đề một lần khi sổ mở, giữ `Map<questionId, NoteRow>`, cập nhật tại chỗ sau mỗi lần lưu/xoá
- Tạo `.../use-note-autosave.ts` — debounce, flush, trạng thái lưu
- Tạo `.../note-editor.tsx` — Tiptap + thanh định dạng
- Tạo `.../note-plain-text.ts` — rút chữ thuần từ JSON Tiptap để làm trích đoạn
- Sửa `scripts/verify-student-bundle.ts` — thêm cặp kiểm NGUỒN/ĐỐI CHỨNG cho `@tiptap` như cặp `perfect-freehand` (dòng 68–70, 94–95)
- Tạo `scripts/verify-note-plain-text.ts` + script npm, thêm vào `verify:all`

## Thiết kế

- Lưu `editor.getJSON()` vào cột `content`. Không lưu, không render HTML thô ở đâu cả (không `dangerouslySetInnerHTML`).
- Upsert chỉ gửi `question_id` và `content`; `user_id` lấy default, các cột còn lại do trigger.
- `useNoteAutosave(questionId, initialContent)`: giữ bản nháp trong ref; khi `questionId` đổi thì flush bản cũ TRƯỚC rồi mới nạp bản mới (tránh ghi nhầm nội dung sang câu khác — khoá lưu đi kèm `questionId` lúc gõ, không phải lúc timer nổ).
- Lỗi mạng: không ném, đặt trạng thái lỗi, lần gõ kế tiếp thử lại. `editor.isEmpty` → `deleteNote`.
- Rỗng chạy đua: nếu một lần lưu đang bay mà có nội dung mới hơn, lưu tiếp sau khi lần trước xong (hàng đợi một chỗ).
- Thanh định dạng dùng nút kiểu `annotation-toolbar.tsx` (hằng `btn`, `active`), có `aria-pressed`, `aria-label` tiếng Việt.
- Chữ trong ô soạn thảo dùng lớp typography sẵn có; danh sách cần CSS `list-disc`/`list-decimal` vì Tailwind reset.

## Các bước

1. Cài thư viện, xác nhận API bản hiện hành.
2. Viết types, api, `note-plain-text` + script verify (JSON lồng danh sách, đoạn rỗng, mark).
3. Viết hai hook; kiểm bằng tay thứ tự flush khi đổi câu nhanh.
4. Viết `note-editor.tsx`.
5. Thêm guard bundle; chạy `npm run verify:student-bundle`, tsc, eslint.

## Xong khi

Guard bundle xanh và CÓ kiểm đối chứng (đi từ file sổ thì thấy `@tiptap`); tsc/eslint sạch.

## Rủi ro

- Ghi nhầm câu khi đổi câu lúc đang debounce → quy tắc flush ở trên, có kịch bản kiểm ở phase 03.
- Tiptap lọt vào bundle học viên qua một import tĩnh vô ý → guard.
