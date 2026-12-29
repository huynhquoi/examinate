# Phase 03 — Khung sổ bên phải

Ưu tiên P2 · 6h · completed · cần phase 02 · [plan](plan.md)

## Tổng quan

Gắn sổ vào màn Luyện tập: nút mở trên thanh công cụ giáo viên, khung cố định bên phải, hai tab.

## Hiện trạng

- `src/features/practice/components/study-session-view.tsx`: giữ `toolsOpen`, nạp động `AnnotationToolkit`, khung `relative` bọc `StudyGroupStep`.
- `annotation-toolkit.tsx`: reducer nét vẽ, có action `clear`; `annotation-toolbar.tsx` 159 dòng (gần trần 200).
- Câu của nhóm: `s.questions` lọc theo `group_id`, sắp theo `question_no` (`study-session-logic.ts:10`); `group.part` có sẵn.

## Yêu cầu

- Nút "Sổ ghi chú" trên thanh công cụ giáo viên (chỉ hiện khi công cụ đang bật).
- Sổ mở: từ `xl` trở lên đề bên trái, sổ bên phải rộng cố định 24rem, dính theo khi cuộn; dưới `xl` sổ là ngăn phủ bên phải 24rem, điện thoại thì toàn chiều rộng (đổi từ `lg`: ở 1024px cột đề chỉ còn ~330px, chữ tràn ô).
- Đầu sổ: tiêu đề "Ghi chú", nút đóng. Tab "Ghi chú" | "Sổ".
- Tab Ghi chú: dòng "Part N · Câu M"; nhóm nhiều câu có hàng nút chọn câu, câu đã có ghi chú có dấu chấm; mặc định câu đầu nhóm; đổi nhóm thì về câu đầu nhóm mới.
- Tab Sổ: ghi chú của đề, sắp theo số câu, mỗi dòng "Part N · Câu M" + trích đoạn ≤ 120 ký tự + nút xoá (có xác nhận). Bấm một dòng → mở ghi chú đó trong tab Ghi chú để sửa, kể cả câu không thuộc nhóm đang hiện; có nút "Về câu đang làm". Trống thì hiện "Chưa có ghi chú nào cho đề này".
- Mở/đóng sổ khi nhóm đang có nét vẽ: xoá nét vẽ và hiện một dòng báo ngắn.
- Phím Ctrl+Z trong ô ghi chú là hoàn tác của ô, không hoàn tác nét vẽ (đã có `isTyping` chặn — kiểm lại với Tiptap).
- Đang gõ ghi chú không làm chọn đáp án hay kích phím tắt của màn làm bài.

## File

- Tạo `src/features/annotate/notebook/teacher-notebook.tsx` (default export, nạp động) — khung, tab, nối hook
- Tạo `.../notebook-question-picker.tsx`, `.../notebook-list.tsx`
- Sửa `annotation-toolkit.tsx` — nhận `notebookOpen`, `onToggleNotebook`; xoá nét vẽ khi cờ đổi mà đang có nét
- Sửa `annotation-toolbar.tsx` — thêm nút sổ (nếu vượt 200 dòng thì tách mảng `TOOLS` ra file riêng)
- Sửa `study-session-view.tsx` — state `notebookOpen`, bố cục hai cột, `lazy(() => import('.../teacher-notebook'))`; nếu vượt 200 dòng thì tách phần công cụ giáo viên thành `study-teacher-tools.tsx`
- Sửa `CLAUDE.md` §4 (bảng mới + lý do ghi thẳng), `docs/deployment.md` (một mục deploy: `db push` rồi Vercel), `README` nếu có liệt kê tính năng giáo viên

## Thiết kế

```
<div class="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-4">   // chỉ khi notebookOpen
  <div class="relative"> StudyGroupStep + AnnotationToolkit </div>
  <aside class="sticky top-0 max-h-[100dvh] ... max-lg:fixed max-lg:inset-0 max-lg:z-40"> TeacherNotebook </aside>
</div>
```

- `TeacherNotebook` nhận `examId`, `part`, danh sách `{ id, questionNo }` của nhóm hiện tại, `onClose`. Tự gọi `useExamNotes(examId)`.
- Câu đang soạn = `selectedQuestionId` (trong nhóm) hoặc `pinnedNote` (mở từ tab Sổ). Đổi nhóm → bỏ `pinnedNote`.
- Sổ đóng thì chỉ ẩn, không gỡ khỏi cây: lưu lỗi lúc đóng vẫn còn chữ để thử lại. Rời màn Luyện tập mới gỡ (flush lúc gỡ).
- Hết phiên (`StudyCompleteView`) thì ẩn sổ.

## Các bước

1. Sửa toolkit + toolbar (nút, xoá nét vẽ).
2. Viết ba component sổ.
3. Sửa `study-session-view.tsx`, kiểm bố cục ở 1440, 1024, 390 px, sáng và tối.
4. Kiểm bằng trình duyệt thật (script trong scratchpad, cổng Vite riêng):
   - giáo viên viết ghi chú có đậm + danh sách cho câu 2 của một nhóm Part 3, tải lại → còn nguyên
   - gõ rồi đổi câu ngay trong 800 ms → mỗi câu đúng nội dung của mình
   - xoá hết chữ → dòng biến khỏi tab Sổ
   - tab Sổ mở ghi chú của nhóm khác, sửa, "Về câu đang làm"
   - mất mạng lúc lưu → báo lỗi, nối mạng lại lưu được
   - mở sổ khi có nét vẽ → nét vẽ mất, có dòng báo
   - gõ phím trong ô ghi chú không chọn đáp án
   - học viên: không nút; gọi thẳng REST bảng → rỗng/bị chặn
   - giáo viên khác đăng nhập: sổ trống
5. Cập nhật tài liệu. Chạy toàn bộ `verify:all`, `verify:student-bundle`, build, tsc, eslint.
6. Giao `reviewer` xem cả ba phase trước khi mở PR.

## Xong khi

Mọi kịch bản ở bước 4 đạt; toàn bộ kiểm tra xanh; tài liệu khớp code.

## Rủi ro

- Lớp phủ nét vẽ (`z-30`, `absolute inset-0`) đè lên sổ → sổ nằm NGOÀI khung `relative`.
- `<main>` là vùng cuộn, không phải cửa sổ: `sticky` phải tính theo `<main>`; kiểm khi nhóm Part 7 dài.
- Deploy: chỉ một migration + frontend; ghi rõ trong runbook là làm SAU ba đợt phân quyền.
