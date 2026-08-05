# Phase 04 — Client: trang sửa đề

**Ưu tiên:** Trung bình · **Trạng thái:** ⚪ chưa làm · **Effort:** L · **Phụ thuộc:** 03

Route `/teacher/exams/:examId/edit`. Hai cột: lưới câu bên trái, thẻ group bên phải.

## Context

- [plan.md](plan.md) · [phase 03](phase-03-client-data-layer.md)
- Mẫu hình dạng: `src/features/result/result-view.tsx` + `components/review-navigator.tsx` + `review-group-card.tsx` — trang xem lại bài, cùng bố cục hai cột
- Mẫu panel media: `src/features/teacher/import/components/import-media-panel.tsx`
- Route đăng ký tại: `src/routes/teacher/teacher-app.tsx`

## Key Insights

**`review-navigator.tsx` KHÔNG dùng lại nguyên được.** Nó phân loại theo `reviewStatus` (đúng/sai/muộn/trống) — ở đây phân loại là **chưa sửa / đã sửa chưa lưu / vừa lưu**. Bê nguyên nguyên tắc thì được: lưới ô số theo part, `title` + `aria-label` bằng CHỮ, chú giải bằng chữ bên dưới. Màu không phải tín hiệu duy nhất — 8% nam giới mù màu đỏ-lục.

**Cổng `is_published` phải hiện ở TRÊN CÙNG, không phải ở nút Lưu.**
GV vào trang, đọc banner, hiểu ngay là không sửa được và biết phải làm gì. Để lộ ra ở lúc bấm Lưu là bắt người ta sửa xong 10 câu rồi mới nói.

**Cảnh báo `review_unlocked` là thứ code không cứu được.** Nếu `attempts.review_unlocked > 0` và GV sắp đổi `correct_answer`, HS đã chép đáp án cũ về. Hiện cảnh báo trong dialog xác nhận trước khi lưu — đúng một lần, không nhai lại.

**Audio ở trang này BẬT `controls`.** Ngược với trang thi (ẩn hẳn, không tua). GV phải nghe được và tua được để soát.

**Mỗi file < 200 dòng.** Thẻ group có media + passage + transcript + 1–4 câu → tách sẵn 4 component, đừng để nó phình rồi mới tách.

## Requirements

### Bố cục

```
┌─ banner khoá (chỉ khi is_published) ──────────────────────┐
│ Đề đang mở — rút đề ở trang Đề thi trước khi sửa    [→]   │
└───────────────────────────────────────────────────────────┘
┌── lưới câu ────┐  ┌── nội dung đề ──────────────────────┐
│ Part 1         │  │ ┌ Part 3 · câu 32–34 ─────────────┐ │
│ [1][2][3][4]…  │  │ │ 🔊 audio [controls] Thay │ Xoá  │ │
│ Part 2         │  │ │ 🖼 ảnh    [preview]  Thay │ Xoá  │ │
│ [7][8][9]…     │  │ │ Passage 1  [textarea]           │ │
│ …              │  │ │ Transcript [textarea]           │ │
│                │  │ │ ── câu 32 ────────────────────  │ │
│ Chú giải:      │  │ │ Đề bài  [textarea]              │ │
│ ▫ chưa sửa     │  │ │ (A)[input] ○ đáp án đúng        │ │
│ ▪ chưa lưu     │  │ │ (B)[input] ●                    │ │
│ ✓ vừa lưu      │  │ │ Giải thích [textarea]           │ │
│                │  │ │ ── câu 33, 34 ──                │ │
│ 3 nhóm chưa lưu│  │ │              [Lưu nhóm này]     │ │
└────────────────┘  │ └─────────────────────────────────┘ │
                    └─────────────────────────────────────┘
```

Rộng `90vw` — cùng lựa chọn với trang xem lại (commit `d1cc56a`).

### Hành vi

| Việc | Chi tiết |
|---|---|
| Bấm ô số | Cuộn tới group chứa câu đó, làm nổi trong 1s |
| Nút Lưu | Disabled khi nhóm chưa bẩn. Đang lưu → spinner, khoá cả nhóm |
| Lưu xong | Toast `Đã lưu nhóm.` · nếu `regraded > 0` → `Đã lưu. Chấm lại 30 bài, 12 bài đổi điểm.` |
| Đổi đáp án | Trước khi gửi, dialog xác nhận: *"Đổi đáp án sẽ chấm lại N bài đã nộp."* + cảnh báo `review_unlocked` nếu có |
| Rời trang còn nhóm bẩn | `beforeunload` (từ phase 03) + chặn điều hướng trong app |
| `is_published` | Toàn trang read-only: mọi input `disabled`, không nút Lưu nào |
| Thay media | Chọn file → đo (nếu audio) → upload → hiện preview mới + nhãn "chưa lưu" |
| Xoá media | Chỉ đánh dấu trong draft. File thật bị xoá lúc server commit |
| Thêm audio ở Part 5–7 | Nút Thêm audio **không hiện** ở group Part 5–7 |

### Cổng client, cổng server

Mọi cổng ở trên đều **đã có bản server-side** (phase 01 + 02). Client chặn để GV không phí công, không phải để bảo mật. Đừng bỏ bên nào.

## Architecture

```
src/routes/teacher/edit-exam.tsx           route shell, useParams, layout 2 cột
src/features/teacher/edit/components/
  edit-navigator.tsx        lưới câu, tô theo trạng thái sửa
  published-lock-banner.tsx banner khoá + link sang trang Đề thi
  group-edit-card.tsx       khung 1 group, nút Lưu, gọi 3 panel dưới
  group-media-panel.tsx     audio (controls) + ảnh: Thay / Thêm / Xoá
  group-passages-panel.tsx  passages[] + transcript
  question-edit-card.tsx    1 câu: đề bài, A–D, radio đáp án, giải thích
  regrade-confirm-dialog.tsx  xác nhận khi đáp án đổi
```

## Related Code Files

**Tạo:** 7 file ở trên

**Sửa:**
- `src/routes/teacher/teacher-app.tsx` — thêm `<Route path="exams/:examId/edit" element={<TeacherEditExam />} />`
- `src/routes/teacher/exams.tsx` — thêm nút `Xem & sửa` mỗi dòng đề

**Đọc để tham chiếu (KHÔNG sửa):**
- `src/features/result/result-view.tsx` — bố cục 2 cột, cách cuộn tới câu
- `src/features/result/components/review-navigator.tsx` — lưới ô số, nguyên tắc a11y
- `src/features/teacher/import/components/import-media-panel.tsx` — chọn file media

## Implementation Steps

1. `edit-exam.tsx` — shell + `useExamEditor`, trạng thái tải/lỗi.
2. `published-lock-banner.tsx` — ngắn, làm sớm để test cổng.
3. `edit-navigator.tsx` — lưới ô, 3 trạng thái, `title` + `aria-label` bằng chữ.
4. `question-edit-card.tsx` — làm trước `group-edit-card` để có cái test.
5. `group-media-panel.tsx` + `group-passages-panel.tsx`.
6. `group-edit-card.tsx` — ghép lại, nút Lưu.
7. `regrade-confirm-dialog.tsx`.
8. Đăng ký route + nút vào ở `exams.tsx`.
9. `npm run typecheck && npm run lint` sau mỗi file.

## Todo List

- [ ] `edit-exam.tsx` (route shell)
- [ ] `published-lock-banner.tsx`
- [ ] `edit-navigator.tsx`
- [ ] `question-edit-card.tsx`
- [ ] `group-media-panel.tsx`
- [ ] `group-passages-panel.tsx`
- [ ] `group-edit-card.tsx`
- [ ] `regrade-confirm-dialog.tsx`
- [ ] Route trong `teacher-app.tsx` + nút trong `exams.tsx`
- [ ] Mọi file < 200 dòng
- [ ] `npm run typecheck && npm run lint` xanh

## Success Criteria

- [ ] Mọi file < 200 dòng (`wc -l`)
- [ ] `npm run typecheck && npm run lint` xanh
- [ ] Không component nào import từ `src/features/exam/` (trang thi) — hai thế giới tách nhau
- [ ] Mỗi ô trong lưới có `aria-label` nói trạng thái bằng CHỮ, không chỉ màu
- [ ] Nút "Thêm audio" không render ở group Part 5–7
- [ ] `is_published = true` → không tìm thấy nút Lưu nào đang enabled

*(Kiểm bằng browser thật ở phase 05.)*

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Render 54 group × 200 câu → trang chậm | Group là đơn vị render, không phải câu. Nếu chậm thật thì mới thêm virtualization — YAGNI cho tới khi đo được |
| `group-edit-card.tsx` phình quá 200 dòng | 3 panel con tách sẵn từ bước 1, không tách sau |
| GV mất công sửa rồi mới biết đề đang khoá | Banner ở TRÊN CÙNG, không ở nút Lưu |
| Bug treo màn hình sống qua typecheck | Phase 05 chạy browser thật — đã sập một lần ở `take-exam.tsx` đúng kiểu này |

## Security Considerations

- Trang này hiện `correct_answer` trên màn hình. Nó nằm trong `RequireAuth` + subtree `/teacher` lazy — HS không tải nổi chunk này. `verify:student-bundle` ở phase 05 kiểm bundle thật.
- Không log payload ra console — `console.log(payload)` ở trang này là in đáp án ra DevTools.

## Next Steps

Phase 05: browser thật, suite offline cho `group-dirty-state`, docs.
