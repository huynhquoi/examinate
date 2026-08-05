# Sửa đề đã nhập — biên bản tư vấn

Ngày: 2026-08-04 · Lens: CTO · Level: medium

---

## Commission

GV nhập đề xong, phát hiện sai: ảnh gắn nhầm, audio sai đoạn, đáp án sai, giải thích thiếu.
Hiện KHÔNG có đường sửa nào ngoài nhập lại cả đề từ Excel.

Yêu cầu gốc: một trang show ra đề, sửa được ảnh / audio / đáp án / lời giải.

---

## Ràng buộc cứng phát hiện lúc đọc codebase

| # | Ràng buộc | Nguồn | Hệ quả |
|---|---|---|---|
| 1 | `questions`, `question_groups` deny-all với `authenticated`; RLS file cấm thẳng việc thêm policy | `20260728120100_rls_policies.sql:37-38` | GV không đọc thẳng được → phải qua Edge Function |
| 2 | Không có storage policy nào cho `storage.objects` | grep toàn bộ migrations | Xem ảnh/audio cũ cũng cần server ký URL |
| 3 | `attempt_answers.question_id → questions(id) on delete cascade` | `20260728120000_initial_schema.sql:177` | Xoá-rồi-nhập-lại = xoá trắng bài làm HS. Đường "re-import đè lên đề cũ" chết ở đây |
| 4 | `protect_submitted_attempt` chỉ chặn DELETE, không chặn UPDATE | `20260731120000_*.sql` | `grade_attempt(uuid)` chấm lại được — đường chấm lại khả thi |
| 5 | CHECK `question_groups_audio_needs_duration` + `question_groups_audio_listening_only` | `20260731160000_audio_per_group.sql:50,56` | audio_url và duration bắt cặp; audio chỉ Part 1–4 |

---

## Quyết định (đã chốt với GV)

| Câu hỏi | Chốt |
|---|---|
| Phạm vi sửa | Toàn bộ nội dung: `question_text`, opt A–D, `correct_answer`, `explanation`, `passages`, `transcript`, ảnh, audio, tên đề. **Cấu trúc khoá cứng** |
| Đề đã có attempt | Chặn khi `is_published = true`. Rút đề → sửa → mở lại. Sau khi đổi đáp án thì tự chấm lại |
| Media | Thay / Thêm / Xoá — cả ba |
| Hình dạng UI | Trang xem đề đầy đủ + danh sách câu bên cạnh (như trang xem lại) |
| Cách lưu | Nút "Lưu nhóm này" trên từng group |
| Chấm lại | Tự động ngay khi lưu, báo `{ regraded, changed }` |
| Kiến trúc | Edge Function `edit-exam` mới |

---

## Ba đường đã cân

### 1. Edge Function `edit-exam` mới — **ĐÃ CHỌN**

Bản sao hình dạng `import-exam`: auth → định tuyến → module mỗi action.
Bốn action: `read` · `save-group` · `upload-media` · `delete-media`.

**Được:** kiểm sở hữu đề một chỗ · `service_role` không rời server · media vốn đã bắt buộc qua EF (ràng buộc #2) nên không đường nào rẻ hơn · hình dạng đã được chứng minh bởi `import-exam`.
**Mất:** ~5 file mới + 1 suite verify + 1 function phải deploy.

### 2. Thêm action vào `import-exam`

**Được:** tái dùng nguyên khối auth, không deploy function mới.
**Mất:** file đang là "3 action, nhập đề từ Excel" thành 7 action với hai việc không liên quan.
Và `action=upload` của import **sinh** `examId` mới, của edit thì **không được** — hai ngữ nghĩa upload trong một file là đúng cách sinh lỗi. Bị loại vì lý do này.

### 3. RPC SECURITY DEFINER + EF chỉ cho media

Giống `exam_question_stats`: hàm SQL kiểm `created_by = auth.uid()` bên trong, client gọi thẳng PostgREST.

**Được:** không qua Deno, nhanh hơn · có tiền lệ trong repo.
**Mất:** xẻ tính năng làm đôi — SQL cho nội dung, Deno cho media → hai chỗ kiểm quyền, hai chỗ sai được.
Và nới allow-list EXECUTE của `authenticated` từ 1 lên 3 hàm, trên những hàm **có** trả `correct_answer`/`explanation`/`transcript`. Bất biến ở `schema-invariants.sql` phải nới theo.

---

## Thiết kế đã chốt

### Trang `/teacher/exams/:examId/edit`

Hai cột:
- **Trái** — lưới ô số 200 câu theo part, tô màu **chưa sửa / đã sửa chưa lưu / vừa lưu** (KHÔNG phải đúng/sai). Bấm → nhảy tới group.
  `review-navigator.tsx` không dùng lại nguyên được (nó phân loại theo `reviewStatus`), nhưng bê nguyên hình dạng lưới + nguyên tắc "màu không phải tín hiệu duy nhất" (`title` + `aria-label` bằng chữ).
- **Phải** — danh sách group, mỗi group một thẻ: media → passage 1–3 → transcript → từng câu (`question_text`, opt A–D, radio chọn đáp án, `explanation`) → nút **Lưu nhóm này** (disabled khi chưa dirty).

Rời trang mà còn nhóm chưa lưu → cảnh báo.

### Cổng chặn — đúng một cái

`is_published = true` → toàn trang read-only + banner *"Đề đang mở — rút đề trước khi sửa"*.
Không thêm cờ mới. Nút rút đề đã có ở `src/routes/teacher/exams.tsx:69`.

### Cấu trúc khoá cứng

Save từ chối: đổi `question_no`, `part`, `group_id`, thêm/xoá câu, thêm/xoá group.
Server chỉ nhận **đúng** danh sách question id đang thuộc group đó — thừa hay thiếu một cái là 400.

Validator dùng lại nguyên, không viết bản thứ hai:
`checkAnswers`, `checkOptions`, `checkPassages` — `scripts/lib/exam-import/validate-question-rows.ts`.

### Media — ghi path MỚI, không đè

Path: `{examId}/{uuid}-{tên file}`.
Thứ tự: **upload mới → ghi DB → xoá cũ.**
Không có khoảnh khắc nào DB trỏ vào chỗ trống. Delete lỗi → file mồ côi vài trăm KB, vô hại.
Đè path cũ thì upload đứt giữa chừng là mất luôn file đang dùng, và CDN có thể còn giữ bản cũ.

- Audio: browser đo `measureAudioSeconds` (đã có, làm tròn LÊN — cùng phép với ffprobe của CLI).
- Xoá audio → set cả `audio_url` và `audio_duration_seconds` về NULL (CHECK bắt cặp).
- Thêm audio vào Part 5–7 → client chặn, DB chặn lần cuối.
- Xem media cũ: `signMediaPaths` sẵn có, TTL 3h — không thêm hằng số mới.

### Chấm lại

Lưu xong, nếu có `correct_answer` đổi:
`grade_attempt(id)` cho mọi attempt `status = 'submitted'` của đề → trả `{ regraded, changed }`
→ toast *"Đã chấm lại 30 bài, 12 bài đổi điểm"*.
`grade_attempt` ghi lại `is_correct` nên trang xem lại của HS tự đúng theo.

---

## Cần canh chừng

1. **`action=read` là lối ra thứ hai của `correct_answer`.** Lối thứ nhất là `get-result`, đã có khối comment cảnh báo riêng. Function mới cần khối tương đương: nó trả đáp án + giải thích + transcript cho `authenticated`, nên **phải** kiểm `exams.created_by = auth.uid()` trước mọi thứ khác. Không kiểm = mọi tài khoản đăng nhập đọc được đề của mọi GV.
2. **Chấm lại không cứu được chuyện lớp học.** Nếu `review_unlocked_at` đã mở và HS đã chép đáp án cũ về, sửa đề xong thì thứ các em cầm là sai. Cần dòng cảnh báo khi đề có attempt đã mở review — chuyện code không giải quyết được, chỉ báo được.
3. **Đổi audio làm lệch timeline nghe.** Vô hại vì cổng chặn đã đảm bảo không ai đang thi. Nhưng nếu sau này nới cổng thì đây là thứ gãy đầu tiên.
4. **File > 200 dòng.** Thẻ group có media + passage + transcript + 1–4 câu — dễ phình. Tách sẵn: `group-media-panel`, `group-passages-panel`, `question-edit-card`.
5. **`crypto.randomUUID()` trong tên file media.** Đừng để client tự đặt path — cùng lỗ hổng mà `write-exam-action.ts:59-69` đã bịt (path media phải nằm dưới `examId` của chính lần nhập đó).

---

## Đo bằng gì

- [ ] Sửa `correct_answer` 1 câu trên đề đã có 3 bài nộp → điểm 3 bài đổi đúng, `is_correct` trên `attempt_answers` đổi theo
- [ ] Đề `is_published = true` → trang read-only, không nút Lưu nào bấm được
- [ ] Thay ảnh 1 group → path mới trong DB, file cũ biến khỏi bucket, đề vẫn thi được
- [ ] Thay audio 1 group → `audio_duration_seconds` mới đúng, timeline nghe cộng dồn đúng
- [ ] Thêm audio vào group Part 6 → bị từ chối (client), và bị từ chối (DB) nếu gọi thẳng function
- [ ] Gọi `edit-exam?action=read` bằng JWT của GV khác → 403, không lộ gì
- [ ] grep response của `action=read` với JWT không sở hữu đề → không có chuỗi `correct_answer`
- [ ] Gửi `save-group` kèm question id lạ → 400, không ghi gì

---

## Câu chưa chốt

- Sửa `title` của đề: nằm trong trang này hay ở danh sách đề (`exams` là bảng GV **có** GRANT, sửa thẳng được, không cần Edge Function)? Nghiêng về sửa thẳng ở danh sách đề — rẻ hơn và không đi nhờ EF.
- Có cần nút "Xem trước như học sinh thấy" không? Chưa ai yêu cầu — YAGNI cho tới khi có.
