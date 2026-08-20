# Phase 05 — GV: shell, đề, học sinh, link lớp

## Context Links

- [plan.md](plan.md) · [phase 01](phase-01-design-tokens-va-co-lap-exam.md) · **`design-usage.md`**
- [CLAUDE.md](../../CLAUDE.md) §7 (TanStack Query **chỉ** trong `/teacher` — đây là subtree đó),
  §9 (`max_uses` + `expires_at` bắt buộc; cảnh báo `practice_enabled` lộ **cả** đáp án **và**
  transcript), §10 (link lớp: chặn/mở lại **giữ nguyên slug**)
- [plan link lớp](../260805-1422-link-lop-thay-link-tung-em/plan.md) — quyết định #4, #6

## Overview

- **Priority:** P2 · **Status:** ⚪ chưa · **Effort:** L (~5h) — 17 file

Khung GV + ba trang GV mở nhiều nhất: danh sách đề, danh sách học sinh, quản lý link lớp.

## Key Insights

1. **`teacher-shell.tsx` mirror `practice-shell.tsx` (phase 02).** Hai phase song song → cùng công
   thức nav trong `design-usage.md`. Khác biệt hợp lệ duy nhất: GV là thanh ngang `sticky`, HS là
   cột dọc — đó là quyết định cũ, giữ.
2. **Khu GV nghiêm túc hơn khu HS.** Pastel dùng **tiết chế**: màu chỉ mang **trạng thái**
   (đang mở / đã chặn / đã nộp / đang làm), không dùng để trang trí. Bảng dữ liệu nền trắng, viền
   mảnh, chữ neutral. Đây là lý do path Claymorphism bị loại ở brainstorm — đừng kéo nó về đây.
3. **Trạng thái link là thứ có nhiều biến thể nhất app** (`exam-link-row.tsx`, 8 class hardcode,
   189 dòng — file lớn nhất phase). Sống / hết hạn / đã chặn / đầy cap. Cần một bảng ánh xạ
   trạng thái → variant `Badge` viết **một lần**, không rải `if` màu.
4. **`practice-toggle.tsx` mang một câu cảnh báo có nghĩa pháp lý/vận hành** (§9: bật
   `practice_enabled` lộ đáp án **và** transcript). Redesign được phép làm nó **nổi hơn**; tuyệt
   đối không được rút gọn hay ẩn sau tooltip.
5. **Không file nào của phase này nằm trong vùng đóng băng.** Rủi ro lây `/t/:token` = 0.
6. **`unlock-review-dialog.tsx` là modal tự dựng.** Giữ nguyên cơ chế (phase 01 đã quyết không thêm
   Radix Dialog) — chỉ restyle khung.

## Requirements

**Functional:** nav GV có icon; trang đề dạng Card list có badge `is_published` / `practice_enabled`;
bảng học sinh dùng `Table` primitive; hàng link có badge trạng thái + hành động rõ; form tạo link
dùng `Input`/`Label` và **hiện rõ hai ô bắt buộc `max_uses` + `expires_at`**.
**Non-functional:** không đổi hook/query key/mutation; không đổi hợp đồng props; giữ
`QueryClientProvider` đúng chỗ trong `teacher-app.tsx`.

## Architecture

```
teacher-app.tsx  (QueryClientProvider — §7, KHÔNG di dời)
  └── require-auth.tsx
      └── teacher-shell.tsx   nav ngang sticky + đăng xuất
          ├── /teacher/login                (ngoài shell)
          ├── /teacher/exams        → publish-toggle · practice-toggle · delete-exam-button
          ├── /teacher/students     → student-row · student-bulk-import
          └── /teacher/exams/:id/attempts
                                    → create-link-form · exam-link-list → exam-link-row
                                    → attempt-status-table · unlock-review-dialog
```

Luồng dữ liệu không đổi: TanStack Query → hook hiện có → props hiện có → chỉ lớp trình bày đổi.

## Related Code Files

**Sửa (17, sở hữu độc quyền):**

| Nhóm | File |
|---|---|
| Khung | `routes/teacher/{teacher-app, teacher-shell, login}.tsx` · `features/teacher/require-auth.tsx` |
| Đề | `routes/teacher/exams.tsx` · `features/teacher/publish-toggle.tsx` · `features/teacher/components/practice-toggle.tsx` · `features/teacher/delete/delete-exam-button.tsx` |
| Học sinh | `routes/teacher/students.tsx` · `features/teacher/components/{student-row, student-bulk-import}.tsx` |
| Link + lượt thi | `routes/teacher/exam-attempts.tsx` · `features/teacher/components/{create-link-form, exam-link-list, exam-link-row, attempt-status-table, unlock-review-dialog}.tsx` |

**KHÔNG sửa (phase 06):** mọi thứ dưới `features/teacher/{edit,import,scores,tools}/` và
`routes/teacher/{results, scores, student-practice, import-exam, edit-exam, tools-pdf-cutter}.tsx`.

## Implementation Steps

1. `teacher-shell.tsx` — nav + icon (`FileText`, `Users`, `Table2`, `Wrench`); active dùng bộ
   `primary-soft` (khớp phase 02); nút Đăng xuất → `Button variant="outline"` + icon `LogOut`.
2. `teacher-app.tsx` / `require-auth.tsx` / `login.tsx` — login thành Card giữa màn khớp công thức
   phase 02; **không chạm `QueryClientProvider`**.
3. `exams.tsx` — mỗi đề một Card: tiêu đề, `Badge` "Đang mở thi" (primary-soft) / "Luyện tập"
   (accent-pink-soft) / "Đã đóng" (muted); hàng hành động dùng `Button` size sm + icon.
   Dọn 3 class hardcode.
4. `publish-toggle.tsx` + `practice-toggle.tsx` — công tắc rõ trạng thái; **giữ nguyên đầy đủ câu
   cảnh báo §9** (đáp án + transcript), hiển thị trong Card cảnh báo `destructive`-nhạt kèm icon
   `TriangleAlert`. Dọn 2+2 class hardcode.
5. `delete-exam-button.tsx` — `Button variant="destructive"` + icon `Trash2`; bước xác nhận giữ nguyên.
6. `students.tsx` + `student-row.tsx` + `student-bulk-import.tsx` — chuyển `<table>` thô sang
   `Table` primitive; ô nhập → `Input`; dọn 3 class hardcode ở bulk-import.
7. `exam-link-row.tsx` — **viết một bảng ánh xạ trạng thái → variant Badge ở đầu file**, rồi dùng.
   Dọn 8 class hardcode. Giữ nguyên nhãn "Mở lại" (slug không đổi — §10).
8. `create-link-form.tsx` — `Input`/`Label`; `max_uses` và `expires_at` là hai trường **bắt buộc
   nhìn thấy được**, không giấu sau "nâng cao" (§9).
9. `exam-link-list.tsx` + `attempt-status-table.tsx` — `Table` primitive; badge trạng thái lượt thi
   (`pending`/`in_progress`/`submitted`/`expired`). Dọn 5 class hardcode ở attempt-status-table.
10. `unlock-review-dialog.tsx` — restyle khung modal, **không đổi cơ chế**.
11. `npm run typecheck && lint && build`; `npm run verify:publish-toggle && verify:link-status`.
12. Chạy mắt: đề (3 trạng thái), học sinh (rỗng + có dữ liệu), link (sống/hết hạn/chặn/đầy cap).

## Todo List

- [ ] teacher-shell + icon nav (khớp công thức phase 02)
- [ ] teacher-app / require-auth / login
- [ ] exams.tsx — Card đề + badge trạng thái
- [ ] publish-toggle + practice-toggle — giữ NGUYÊN VĂN cảnh báo §9
- [ ] delete-exam-button
- [ ] students + student-row + student-bulk-import → `Table`/`Input`
- [ ] exam-link-row — bảng ánh xạ trạng thái→badge, dọn 8 class hardcode
- [ ] create-link-form — `max_uses` + `expires_at` nhìn thấy được
- [ ] exam-link-list + attempt-status-table → `Table`
- [ ] unlock-review-dialog — restyle khung, giữ cơ chế
- [ ] typecheck/lint/build + `verify:publish-toggle` + `verify:link-status`
- [ ] Chạy mắt 3 nhóm màn

## Success Criteria

- `git status` chỉ báo đúng 17 file trên.
- `grep -rE "(bg|text|border)-(emerald|amber|slate|gray|zinc)-[0-9]"` trên 17 file → **rỗng**.
- `grep -n "QueryClientProvider" src/routes/teacher/teacher-app.tsx` → còn đúng 1, không xuất hiện
  ở file nào khác (§7).
- Câu cảnh báo `practice_enabled` vẫn nhắc **cả hai** hệ quả: đáp án/giải thích **và** transcript (§9).
- Form tạo link vẫn buộc nhập `max_uses` và `expires_at`.
- Trạng thái "Đã chặn → Mở lại" vẫn hiển thị **cùng slug**, không gợi ý tạo link mới.

## Risk Assessment

| Rủi ro | KN | TĐ | Đối sách |
|---|---|---|---|
| Rút gọn cảnh báo `practice_enabled` cho "gọn UI" | Trung bình | **Cao** — GV bật nhầm lúc đang thi (§9) | Ghi rõ ở bước 4 + Success Criteria |
| `create-link-form` giấu `max_uses`/`expires_at` vào mục "nâng cao" | Trung bình | **Cao** — đó là hai cái phanh duy nhất của endpoint ghi mở cho `anon` | Bước 8 + Success Criteria |
| Chuyển `<table>` sang `Table` primitive làm vỡ cột trên mobile | Trung bình | Thấp | Giữ `overflow-x-auto` bọc ngoài như hiện tại |
| `verify:link-status`/`verify:publish-toggle` đọc source → đỏ oan | Thấp | Trung bình | Chạy lấy baseline TRƯỚC khi sửa |
| Kéo `QueryClientProvider` lên `app.tsx` khi "dọn khung" | Thấp | **Rất cao** (§7 + bundle trang thi) | Success Criteria có grep; `verify:student-bundle` bắt lần hai |
| Pastel dùng trang trí làm khu GV mất nghiêm túc | Trung bình | Thấp | Key Insight 2: màu chỉ mang trạng thái |

## Security Considerations

- **Không đưa `correct_answer`/`explanation` ra bất kỳ màn nào của phase này.** Chúng chỉ có ở
  `get-result` và `edit-exam?action=read` (phase 06) — phase này không chạm.
- Không nới `verify_jwt`, không đụng `require-auth.tsx` về mặt logic.
- Trang link lớp là nơi GV cấp credential cho học sinh — mọi thay đổi làm `max_uses`/`expires_at`
  khó thấy hơn là hạ mức bảo mật, dù chỉ là chuyện trình bày.

## Next Steps

Nạp kết quả vào phase 07. Phase 06 chạy song song, không chờ phase này.
