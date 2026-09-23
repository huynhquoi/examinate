# Ứng viên hạ 12px (`text-xs`) — chờ duyệt

**ĐÃ DUYỆT 2026-09-23: áp 1–13,17,19,22,24,27–31,38–39; giữ phần còn lại.**

Sinh tự động ở Phase 01, bước 5 (implementer). Sau khi user duyệt, đã áp đúng 24 dòng nêu trên
bằng `Edit` từng chỗ (không sed toàn cục) — xem `git diff` các file tương ứng. Các dòng còn lại
(14–16, 18, 20, 21, 23, 25–26, 32–37) giữ nguyên `text-sm` theo quyết định duyệt: nhóm C
(32–37) là `/t/:token`/dùng chung — chỉ đổi tiêu đề, không đổi phần này.

## Cách đọc

- Cột "trích": rút gọn dòng JSX/class liên quan, không phải nguyên văn cả file.
- Cột "lý do": vì sao dòng này khớp mẫu note/badge/meta (đếm số, ngày giờ, chú thích, banner).
- Cột "(dùng chung?)": **CÓ** = file này còn được `/t/:token` hoặc cả thi lẫn luyện tập dùng
  chung (theo bảng "Quyết định từng file dùng chung" ở `phase-01-thang-co-chu.md`) — đổi ở
  đây đổi luôn màn thi thật. **ĐÓNG BAO** = nằm trong 21 file `EXAM_CLOSURE_TSX_FILES`
  (`scripts/verify-exam-theme-isolation.ts`) — đổi cỡ chữ ở đây KHÔNG vi phạm guard (guard chỉ
  kiểm palette/token màu), nhưng đây là bề mặt hiển thị của bài thi thật, cần cẩn trọng hơn khi
  duyệt vì không có ảnh trước/sau tự động.

Loại đã CỐ Ý bỏ qua khỏi danh sách (không phải "quên"):
- Mọi câu "Đang tải…", thông báo lỗi, mô tả nội dung dài (>1 dòng câu văn đầy đủ) — đây là
  thông tin CHÍNH cần đọc được, không phải ghi chú phụ; hạ xuống 12px là đúng loại rủi ro Risk
  Assessment của phase này đã cảnh báo ("12px áp tràn lan, chữ khó đọc").
- `text-muted-foreground` trong nav của `teacher-shell.tsx`/`practice-shell.tsx` — ngoài phạm vi
  Phase 01 (nav viết lại ở phase 03, quyết định đã chốt trong `plan.md`).
- `DropdownMenuShortcut` (`ui/dropdown-menu.tsx:185`) — component có sẵn của shadcn, KHÔNG nơi
  nào trong app import nó (`grep DropdownMenuShortcut` chỉ ra chính định nghĩa) → không có bề
  mặt hiển thị thật để mà đổi.
- Dòng `bỏ dở` ở `practice-history-table.tsx:93` — đã là `text-xs` từ bước 4 (cơ học
  `text-[11px]` → `text-xs`, không phải ứng viên chờ duyệt).

---

## A. Giáo viên (GV) — `/teacher/*`, không đụng thi/luyện tập

### A1. Đếm số

1. `src/routes/teacher/students.tsx:54` — `<p className="text-sm text-muted-foreground">{students.data.length} em</p>` — đếm số học sinh cạnh tiêu đề trang, giống mẫu "meta đếm số" — (dùng chung? KHÔNG)
2. `src/routes/teacher/exam-attempts.tsx:75` — `<p className="text-sm text-muted-foreground">{attempts.data.length} lượt</p>` — đếm số lượt cạnh tiêu đề trang — (KHÔNG)
3. `src/routes/teacher/exam-attempts.tsx:173` — `<p className="text-sm text-muted-foreground">Tự cập nhật mỗi 30 giây</p>` — dòng trạng thái phụ dưới sub-heading "Theo dõi" (đã giữ 14px theo Q2), bản thân dòng mô tả tần suất polling — (KHÔNG)
4. `src/features/teacher/components/practice-weak-questions-table.tsx:70` — `<span className="text-muted-foreground text-sm tabular-nums">{percent}%</span>` — phần trăm phụ cạnh số chính trong bảng — (KHÔNG)
5. `src/features/teacher/components/question-stats-table.tsx:85` — `<span className="text-muted-foreground text-sm tabular-nums">{percent}%</span>` — cùng mẫu — (KHÔNG)
6. `src/features/teacher/components/practice-top-wrong-table.tsx:60` — `<span className="text-muted-foreground text-sm tabular-nums">{percent}%</span>` — cùng mẫu — (KHÔNG)
7. `src/features/teacher/import/components/import-summary-table.tsx:27` — `<span className="text-muted-foreground ml-1 text-sm font-normal">/{expected}</span>` — mẫu số của phân số đếm câu import — (KHÔNG)
8. `src/features/teacher/import/components/import-summary-table.tsx:55` — span đếm số tương tự dòng 27 — (KHÔNG)

### A2. Ngày giờ

9. `src/features/teacher/components/attempt-status-table.tsx:86` — `<TableCell className="text-sm text-muted-foreground">{time(started)}</TableCell>` — cột thời gian trong bảng theo dõi — (KHÔNG)
10. `src/features/teacher/components/attempt-status-table.tsx:87` — cột thời gian khác cùng bảng — (KHÔNG)
11. `src/features/teacher/components/score-table.tsx:122` — `<TableCell className="text-muted-foreground text-sm">{time(a.submitted_at)}</TableCell>` — thời điểm nộp bài trong bảng điểm — (KHÔNG)
12. `src/features/teacher/components/exam-link-row.tsx:110` — `<TableCell className="text-sm text-muted-foreground">` (số lượt dùng link) — (KHÔNG)
13. `src/features/teacher/components/exam-link-row.tsx:120` — `<TableCell className="text-sm text-muted-foreground">{fmt(l.expires_at)}</TableCell>` — hạn dùng link — (KHÔNG)

### A3. Chú thích dưới sub-heading / input (câu ngắn, mô tả cách dùng)

> Nhóm này BORDERLINE — nhiều dòng là câu văn đầy đủ (1-2 câu), không chỉ vài chữ. Cân nhắc kỹ
> trước khi duyệt: 12px cho cả câu dài có thể khó đọc hơn là giúp phân cấp.

14. `src/features/teacher/components/create-link-form.tsx:70` — `<p className="mt-0.5 text-sm text-muted-foreground">Một link cho cả lớp. Học sinh mở link, nhập họ tên, là vào bài.</p>` — chú thích dưới sub-heading "Tạo link cho lớp" — (KHÔNG)
15. `src/features/teacher/components/create-link-form.tsx:157` — `<p className="text-sm text-muted-foreground">Số lượt tự điền theo {...}</p>` — chú thích dưới form field `max_uses` — (KHÔNG)
16. `src/features/teacher/components/student-bulk-import.tsx:42` — chú thích định dạng dán danh sách ("Mỗi dòng một em: ...") — (KHÔNG)
17. `src/features/teacher/components/student-bulk-import.tsx:74` — `Sẽ thêm {n} học sinh:` — preview đếm trước khi ghi, gần mẫu "đếm số" hơn caption — (KHÔNG)
18. `src/features/teacher/import/components/import-media-panel.tsx:53` — chú thích yêu cầu file audio/ảnh dưới sub-heading "2. Chọn file audio và ảnh" — (KHÔNG)
19. `src/features/teacher/import/components/import-media-panel.tsx:69` — `Đang đo độ dài audio… {done}/{total}` — trạng thái tiến trình, có đếm số — (KHÔNG)
20. `src/features/teacher/import/components/tape-cutter-panel.tsx:38` — chú thích dưới sub-heading "cắt một băng dài" — (KHÔNG)
21. `src/features/teacher/import/components/tape-cutter-panel.tsx:55` — `Chọn file Excel trước — tên file lấy từ cột audio_file.` — điều kiện tiên quyết ngắn — (KHÔNG)
22. `src/features/teacher/import/components/tape-cutter-panel.tsx:139` — `<span className="text-muted-foreground text-sm">dạng 1:35 hoặc 95</span>` — gợi ý định dạng nhập liệu cạnh input, đúng mẫu "chú thích dưới input" nhất trong nhóm — (KHÔNG)
23. `src/routes/teacher/import-exam.tsx:70` — chú thích dưới sub-heading "1. File Excel" — (KHÔNG)
24. `src/routes/teacher/edit-exam.tsx:112` — `{n} lượt · {n} đã nộp · {n} đang thi` — dòng meta đếm số ngay dưới `<h1>` (khác các caption mô tả dài ở trên, đây thuần số liệu) — (KHÔNG)

### A4. Caption mô tả trang (dưới `<h1>`) — KHÔNG khuyến nghị hạ

> Liệt kê để đầy đủ theo tiêu chí grep, nhưng đây là câu giới thiệu chức năng trang, không phải
> ghi chú phụ — đề xuất GIỮ 14px. Đưa vào để user tự quyết, không tự loại.

25. `src/routes/teacher/tools-pdf-cutter.tsx:11` — `File không rời máy bạn — mọi thứ chạy trong trình duyệt.` — (KHÔNG)
26. `src/routes/teacher/scores.tsx:37` — mô tả 2 câu về cách dùng bảng quy đổi — (KHÔNG)

### A5. Banner cảnh báo (đề đang mở / đáp án vừa đổi)

27. `src/features/teacher/edit/components/published-lock-banner.tsx:21` — `<p className="text-muted-foreground mt-0.5 text-sm">Rút đề xuống ở trang Đề thi rồi quay lại...</p>` — dòng phụ dưới tiêu đề banner (tiêu đề `text-sm font-semibold` giữ nguyên theo Q2-tương-tự) — (KHÔNG)
28. `src/features/teacher/edit/components/regrade-prompt.tsx:38` — dòng phụ dưới "Đáp án vừa đổi" — (KHÔNG)

---

## B. Học sinh / Luyện tập (HS) — `/practice`, `/dictation`, `/history`

### B1. Đếm số

29. `src/features/dictation/components/cloze-transcript.tsx:100` — `<p className="text-muted-foreground text-sm">Đã đục {cloze.blankCount} từ.</p>` — meta đếm số ô trống — (KHÔNG)
30. `src/features/practice/components/practice-exam-detail.tsx:105` — `<p className="text-muted-foreground text-sm">Đã luyện {exam.practiceCount} lượt</p>` — meta dưới `<h1>` đề — (KHÔNG)
31. `src/features/practice/components/practice-review.tsx:25` — `<span className="text-muted-foreground ml-1.5 text-sm font-normal">câu đúng</span>` — nhãn đơn vị cạnh số điểm lớn — (KHÔNG)

---

## C. Dùng chung thi + luyện tập / Đóng bao `/t/:token` — CẨN TRỌNG

> Đổi các dòng dưới đây ảnh hưởng CẢ màn thi thật lẫn (nếu có) màn luyện tập. Theo bảng quyết
> định ở `phase-01-thang-co-chu.md`, `answer-review`/`review-group-card`/`review-navigator`/
> `review-question-card` mặc định KHÔNG đổi — các dòng dưới đây là đúng loại ứng viên phase đó
> dành riêng chỗ để ghi cờ, KHÔNG tự áp nếu chưa duyệt.

32. `src/features/result/components/part-breakdown.tsx:40` — `<span className="text-muted-foreground ml-1.5 text-sm">{SECTION_OF(r.part)}</span>` — nhãn "(Nghe)"/"(Đọc)" cạnh số Part, đúng mẫu meta — **(dùng chung: ĐÓNG BAO — `part-breakdown.tsx` nằm trong 21 file, chỉ dùng ở trang kết quả thi thật, KHÔNG dùng ở luyện tập)**
33. `src/features/result/components/score-summary.tsx:24` — `{raw !== null && <p className="text-muted-foreground mt-0.5 text-sm">{raw} câu đúng</p>}` — số câu đúng phụ dưới điểm quy đổi lớn — **(ĐÓNG BAO)**
34. `src/features/result/components/score-summary.tsx:51` — `<p className="text-muted-foreground mt-1 text-sm">trên 990</p>` — đơn vị phụ dưới tổng điểm — **(ĐÓNG BAO)**
35. `src/features/result/components/review-navigator.tsx:59` — `{wrongCount} câu sai · bấm để tới câu đó` — dòng hướng dẫn phụ dưới "Danh sách câu" — **(ĐÓNG BAO)**
36. `src/features/result/components/review-navigator.tsx:103` — `<span className="text-muted-foreground flex items-center gap-1 text-sm">` (nhãn chú giải màu: "Đúng"/"Sai"/...) — đúng mẫu legend/badge nhỏ — **(ĐÓNG BAO)**
37. `src/features/exam/components/passage-panel.tsx:60` — `<p className="text-muted-foreground mb-2 text-sm font-semibold tracking-wide uppercase">` (nhãn "Đoạn văn N") — **(dùng chung THẬT: `passage-panel.tsx` dùng cả ở `/t/:token` LẪN `/practice` — đổi ở đây đổi cả hai vùng, khác các dòng ĐÓNG BAO ở trên vốn chỉ ảnh hưởng trang kết quả)**

**Tương đương ở phía GV (không dùng chung với thi, nhưng cùng mẫu UI với review-navigator ở trên):**

38. `src/features/teacher/edit/components/edit-navigator.tsx:59` — dòng hướng dẫn phụ dưới "Danh sách câu" (bản sửa đề của GV, KHÔNG phải `review-navigator` dùng chung) — (KHÔNG)
39. `src/features/teacher/edit/components/edit-navigator.tsx:104` — nhãn chú giải màu, cùng mẫu — (KHÔNG)

---

## Tóm tắt để duyệt nhanh

| Nhóm | Số dòng | Khuyến nghị |
|---|---|---|
| A1/A2 Đếm số + ngày giờ (GV) | 1–13 | Ứng viên tốt cho 12px |
| A3 Chú thích ngắn dưới input/sub-heading (GV) | 14–24 | Đa số ổn, riêng #17/#19/#24 gần "đếm số" hơn caption |
| A4 Mô tả trang dưới `<h1>` (GV) | 25–26 | Đề xuất KHÔNG hạ — câu văn đầy đủ |
| A5 Banner cảnh báo (GV) | 27–28 | Ứng viên tốt |
| B1 Đếm số (HS) | 29–31 | Ứng viên tốt |
| C Dùng chung / đóng bao thi | 32–37 | Cẩn trọng — cần duyệt riêng, ảnh hưởng `/t/:token` hoặc cả hai vùng |
| C (GV, không dùng chung) | 38–39 | Ứng viên tốt |

**Chờ user duyệt dòng nào trước khi áp.** Không có dòng nào trong file này đã được sửa trong
code — bước 5 của Phase 01 dừng lại ở đây theo đúng "Cổng duyệt" trong `phase-01-thang-co-chu.md`.
