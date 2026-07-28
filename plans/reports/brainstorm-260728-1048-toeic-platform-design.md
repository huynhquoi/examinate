# Brainstorm — TOEIC Test Platform (examinate)

- Ngày: 2026-07-28
- Lens: CTO (mặc định)
- Input: `CLAUDE.md` (ý tưởng dự án, chưa có code, chưa có git)
- Trạng thái: **thiết kế đã chốt**, chờ blueprint

---

## 1. Commission

Web app cho **một giáo viên** tổ chức thi thử TOEIC full test (200 câu, có audio) cho lớp đóng ~30 học sinh, **thi online tại nhà**. Không thương mại, không public, không đăng ký tự do.

Stack: React 18 + Vite, Tailwind + shadcn/ui, Supabase (Postgres/Auth/Storage/Edge Functions), deploy Vercel.

---

## 2. Lỗ hổng phát hiện trong CLAUDE.md

| # | Vấn đề | Mức | Trạng thái |
|---|--------|-----|-----------|
| 1 | Schema thiếu bảng `students`; `exam_attempts.student_id` trỏ vào hư không | Chặn | ✅ Giải quyết |
| 2 | Mâu thuẫn auth: §1 "link token riêng" vs §7 "tự tạo tài khoản từng HS" | Chặn | ✅ Giải quyết |
| 3 | Timer không nhất quán: duration theo section nhưng `part_started_at` theo part | Chặn | ✅ Giải quyết |
| 4 | §8 bước 6 "quá giờ → reject" = mất trắng bài học sinh | Cao | ✅ Giải quyết |
| 5 | Chưa định nghĩa client ghi `attempt_answers` bằng cơ chế nào | Cao | ✅ Giải quyết |
| 6 | Repo public + Supabase: rò `service_role` key = bypass toàn bộ RLS | Cao | ✅ Giải quyết |
| 7 | Pipeline nhập đề là sub-project riêng, ~3–6h người/đề; storage math giả định 50 đề = 200h+ | Trung | ✅ Giải quyết |
| 8 | 30 HS preload 21MB đồng thời | Trung | ✅ Không còn là vấn đề — thi online tại nhà, tải rải rác |
| 9 | Nguồn bảng `score_conversion` chưa xác định (mỗi form đề có bảng khác nhau) | Trung | ⚠️ **Còn mở** |

---

## 3. Quyết định đã chốt

### Audio & thi
- **Thi online tại nhà**, mỗi học sinh stream audio riêng. Không phải phòng thi tập trung.
- **Listening liền mạch 45 phút**: bấm start một lần, 4 file Part 1–4 nối tiếp tự động, không nghỉ giữa. Giống băng thi thật.
- Preload file part kế tiếp trong lúc đang phát part trước.
- Resume sau F5: seek tới `now - listening_started_at`.
- **Stall credit**: client báo sự kiện `stalled`, server bù tối đa **180s** cho cả section. Đủ cứu mạng chập chờn, không đủ để lạm dụng.

### Timer
- **2 section**: Listening 45' (2700s) / Reading 75' (4500s).
- Reading tự do di chuyển giữa Part 5–7.
- Hết giờ Listening → tự động sang Reading, **không quay lại**.
- Bỏ `current_part` / `part_started_at`.

### Định danh
- **Token-only, không tài khoản.** GV tạo bảng `students`, sinh token/học sinh.
- Token one-time: `pending` → `in_progress` khi mở lần đầu. Mở lại khi `in_progress` = resume. Mở lại khi `submitted` = trang kết quả. Quá `expires_at` khi còn `pending` = `expired`.

### Hết giờ / bỏ dở
- **Clamp**: submit muộn VẪN nhận, chỉ chấm câu có `server_synced_at` trước deadline (+30s grace). Không dùng `answered_at` do client khai.
- **Auto-grade cron**: quét attempt quá hạn, tự chấm, chuyển `status=submitted`. Học sinh không mất trắng, GV luôn có điểm.

### Xem lại sau khi nộp
- Nộp xong: **điểm quy đổi + số câu đúng mỗi part hiện ngay**.
- Đáp án / transcript / giải thích: chỉ hiện khi GV mở cờ, **per-attempt** (`review_unlocked_at`), không phải per-exam.
- Lý do per-attempt: cờ trên `exams` là bẫy — dùng lại đề cho lớp sau mà quên tắt là lộ đáp án ngay từ đầu.

### Thi lại
- Mặc định mỗi `(student, exam)` một attempt. **Không** ràng buộc UNIQUE ở DB.
- Gặp sự cố → GV bấm sinh attempt mới. Có kiểm soát, có dấu vết.
- Học sinh không tự bấm làm lại được.

### Repo & deploy
- **Deploy: Vercel.** Preview deploy tắt hẳn.
- **Repo private ngay từ commit đầu.** Private repo miễn phí trên GitHub; không lợi ích nào của public bù nổi rủi ro rò `service_role` key.
- Đổi public → private KHÔNG xoá được history đã bị clone/index.
- Tắt hẳn Vercel preview deploy (preview URL là public).

### Scope v1 nhập đề
- **1 đề, nhập tay vào Excel.** Chỉ xây validator + importer. **Không** xây AI extract pipeline ở v1.
- Lý do: chứng minh toàn bộ luồng thi chạy được trước, rồi mới tự động hoá phần tốn công. Tránh xây tool cho quy trình chưa biết đúng hay sai.

---

## 4. Paths đã cân nhắc — lưu đáp án

| | Cách làm | Pros | Cons | Verdict |
|---|---|---|---|---|
| A | Mỗi câu trả lời = 1 Edge Function call | Server toàn quyền | ~6000 invocation/buổi, latency cộng dồn, lãng phí | ❌ |
| B | `start-attempt` phát JWT ngắn hạn (claim `attempt_id`), client ghi thẳng DB qua RLS | Ít round-trip, pattern chuẩn Supabase | Tự ký JWT bằng JWT secret; RLS phải tự kiểm deadline bằng subquery mỗi lần ghi; nhiều chỗ sai lặng lẽ, khó debug | ❌ |
| C | Debounce 3–5s, flush câu vừa đổi | ~1200 invocation/buổi | Vẫn là "ghi theo từng câu", phức tạp thừa | ❌ |
| D | **localStorage là nơi làm việc; snapshot toàn bộ lên server mỗi 120s + mốc quan trọng** | Thao tác của HS tức thì, không chờ mạng; ~1800 invocation/buổi; client KHÔNG chạm DB → NEVER #2 nguyên vẹn; server tự đóng dấu thời gian nhận nên clamp + cron auto-grade vẫn đúng | Xấu nhất mất 2 phút bài làm | ✅ **Chọn** |

### Chi tiết Path D

**Client:**
- Mọi lựa chọn đáp án ghi ngay vào `localStorage` (KHÔNG dùng `sessionStorage` — nó chết khi đóng tab).
- F5 / mở lại tab: khôi phục tức thì từ localStorage, không đợi round-trip.
- localStorage chỉ chứa lựa chọn của chính học sinh, **không chứa đáp án đúng** → không phải lỗ hổng.

**Đẩy snapshot** (toàn bộ map đáp án, không phải delta) qua Edge Function `sync-answers` khi:
- Mỗi **120 giây**
- Chuyển section (Listening → Reading)
- `visibilitychange` → hidden
- `beforeunload`
- Submit (lần cuối)

**Server:** upsert vào `attempt_answers`, tự đóng dấu `server_synced_at` cho mỗi batch. **Không tin `answered_at` do client khai.**

### Vì sao không phải "chỉ đẩy 1 lần lúc submit"

Đã cân nhắc và loại. Hai hệ quả:
1. Laptop sập / đóng nhầm tab / hết pin → server chưa từng thấy đáp án nào → cron auto-grade chấm 0 điểm. Đúng cảnh mà quyết định "clamp" ở §3 sinh ra để tránh.
2. `answered_at` do client tự khai → submit ở phút 130 mà khai là phút 100, server không có cách nào biết. Clamp mất hiệu lực cưỡng chế.

Snapshot thưa giữ được cả hai tính chất mà vẫn không phải "ghi từng câu".

---

## 5. Schema sửa đổi (delta so với CLAUDE.md §4)

```
students                              -- MỚI
  id, full_name, student_code, class_label, created_by, created_at

exam_attempts
  - current_part                      -- BỎ
  - part_started_at                   -- BỎ
  + listening_started_at  timestamptz
  + reading_started_at    timestamptz
  + submitted_at          timestamptz
  + stall_credit_seconds  int DEFAULT 0     -- cap 180
  + review_unlocked_at    timestamptz

attempt_answers
  + is_correct        boolean         -- ghi lúc chấm; trang xem lại chỉ cần 1 join
  + server_synced_at  timestamptz     -- server tự đóng dấu; KHÔNG tin answered_at do client khai
```

Giữ nguyên: `exams`, `question_groups`, `questions`, `score_conversion`.
Giữ nguyên nguyên tắc "mọi part đều đi qua `question_groups`" — đúng, không đụng.

---

## 6. Thứ tự triển khai (sửa §8)

| # | Việc | Verify |
|---|------|--------|
| 1 | Schema + RLS + bảng `students` + seed `score_conversion` | Anon key query `questions` → rỗng/lỗi |
| 2 | Excel importer + validator (đề nhập tay) | Import 1 đề thật: đủ 200 câu, số group khớp §3 |
| 3 | Edge Function `start-attempt` | grep response JSON: không có chuỗi `correct_answer` |
| 4 | UI Reading (Part 5–7) + localStorage + `sync-answers` snapshot | Làm hết 100 câu, F5 giữa chừng không mất đáp án; kill tab → mở lại máy khác vẫn còn bài tới snapshot gần nhất |
| 5 | **`submit-attempt` + chấm + clamp + cron auto-grade** | Giả lập quá giờ → clamp đúng, không mất bài |
| 6 | Audio layer Part 1–4: liền mạch, resume-by-offset, stall credit | Reload giữa Part 3 → resume đúng giây, không tua được |
| 7 | Trang GV: CRUD students + sinh token hàng loạt | 30 token, mỗi token dùng đúng 1 lần |
| 8 | Trang kết quả + xem lại (review unlock per-attempt) | Đáp án chỉ lộ khi GV mở cờ |

**Thay đổi so với §8 gốc:** đảo bước 5 và 6. Xong bước 5 là có **bài thi Reading-only hoàn chỉnh, chấm được điểm** — tổ chức thi thử thật với lớp được ngay, trước khi động vào phần audio phức tạp nhất. Thứ tự cũ bắt build xong audio mới có thứ chạy đầu-cuối.

---

## 7. Cần theo dõi khi triển khai

- **`service_role` key**: chỉ tồn tại trong Supabase Edge Function secrets. Không bao giờ trong repo, không bao giờ trong biến môi trường frontend. Đây là điểm sụp đổ duy nhất của toàn bộ mô hình bảo mật.
- **`.gitignore` từ commit #1**: `*.xlsx`, `/exam-source/`, `/seed/`, media, `.env*`. Thêm `gitleaks` pre-commit hook.
- **Vercel preview deploy: tắt hẳn**, không chỉ đặt mật khẩu.
- **Autoplay policy**: trình duyệt chặn autoplay không có user gesture — nút "Bắt đầu" của học sinh chính là gesture đó. Đừng để logic nào tự play trước khi bấm.
- **Tab backgrounding trên mobile**: iOS Safari pause audio khi chuyển tab. Kết hợp với timer neo theo wall-clock → học sinh mất thời gian. Stall credit 180s là lưới an toàn, nhưng nên khuyến cáo học sinh dùng máy tính.
- **Bảng đáp án cuối sách**: OCR riêng, đối chiếu 2 lần. Sai 1 ô là hỏng đề và validator KHÔNG bắt được loại lỗi này.
- **Đừng build cho 50 đề.** Storage math trong CLAUDE.md giả định quy mô chưa tồn tại.
- **`beforeunload` không đáng tin tuyệt đối** — trình duyệt crash hoặc kill process thì không bắn. Đó chính là lý do vẫn giữ nhịp 120s, không chỉ dựa vào các mốc sự kiện.
- **`sync-answers` phải idempotent**: snapshot gửi toàn bộ map đáp án nên cùng một batch gửi lại 2 lần phải cho cùng kết quả. Dùng upsert theo PK `(attempt_id, question_id)`.

---

## 8. Tiêu chí thành công

- Anon key không đọc được bất kỳ dòng nào của `questions` — kiểm bằng script, không kiểm bằng mắt.
- Response của `start-attempt` không chứa chuỗi `correct_answer` / `explanation` — grep, đưa vào test.
- Một học sinh làm hết 200 câu, F5 nhiều lần, không mất đáp án nào.
- Giả lập mất điện giữa chừng → cron chấm được phần đã làm.
- 30 token sinh cùng lúc, mỗi token dùng đúng 1 lần.

---

## 9. Câu hỏi còn mở

1. **Nguồn bảng `score_conversion`** — CÒN MỞ. Mỗi form đề TOEIC có bảng quy đổi riêng. Cần bạn cung cấp bảng từ sách nguồn, hoặc chọn một bảng chuẩn công bố để dùng chung cho mọi đề (chấp nhận sai số). Đây là dữ liệu, không phải quyết định thiết kế — không chặn việc lập kế hoạch, nhưng chặn bước 1 (seed).

~~2. Thi lại~~ → đã chốt: một lần, GV cấp lại nếu cần.
~~3. Vercel hay Netlify~~ → đã chốt: Vercel.

---

## 10. Đã áp dụng vào CLAUDE.md

Toàn bộ quyết định trên đã được ghi vào `CLAUDE.md` (2026-07-28). Thay đổi:

- §1 — thi online tại nhà; token-only; Auth chỉ cho GV; deploy Vercel
- §2 — NEVER #4 mới (không tin mốc thời gian client gửi), NEVER #7 mới (`service_role` key); đánh số lại 4→5…8→10
- §4 — thêm bảng `students`; bỏ `current_part`/`part_started_at`; thêm `listening_started_at`, `reading_started_at`, `submitted_at`, `stall_credit_seconds`, `review_unlocked_at`, `server_synced_at`, `is_correct`
- §5 — ghi rõ AI extract HOÃN ở v1
- §6 — viết lại: audio liền mạch 45', không start theo part, resume-by-offset, stall credit 180s, ghi chú autoplay policy
- §7 **(mới)** — lưu đáp án: localStorage + snapshot 120s; clamp thay reject; cron auto-grade
- §8 **(mới)** — xem lại sau khi nộp: điểm ngay / đáp án khi GV mở
- §9 — cấu hình: repo private, gitleaks, tắt hẳn preview deploy, `service_role` key
- §10 — đảo bước 5↔6, cập nhật tiêu chí verify
- §12 — sửa tham chiếu "mục 7" → "mục 9"
