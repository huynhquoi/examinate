# CLAUDE.md — TOEIC Test Platform

Hướng dẫn cho AI assistant làm việc trong repo này.

---

## 1. Bối cảnh

Web app cho **một giáo viên** tổ chức thi thử TOEIC full test (200 câu, có audio) cho **lớp học đóng ~30 học sinh**. Học sinh **thi online tại nhà**, không phải phòng thi tập trung.

Luồng chính:
1. GV import đề từ file Excel + upload media
2. GV tạo danh sách học sinh, sinh link token riêng cho từng em, có hạn (1 giờ → 1 ngày)
3. Học sinh mở link — **không cần tài khoản, không mật khẩu** — làm bài trong giới hạn thời gian
4. Chấm điểm server-side, quy đổi ra thang TOEIC, GV xem kết quả

**Không thương mại hoá. Không public. Không đăng ký tự do.**

### Tech stack
- React 18 + Vite
- Tailwind CSS + shadcn/ui
- Supabase (Postgres + Storage + Edge Functions). **Auth chỉ dùng cho tài khoản GV**, học sinh đi bằng token
- **TanStack Query — CHỈ trong subtree `/teacher`.** `QueryClientProvider` đặt trong route GV, KHÔNG đặt ở app root. Xem §7 để biết lý do
- Deploy: **Vercel** (preview deploy tắt hẳn)
- Font: Montserrat

Dự án **đứng riêng**, DB riêng, không dùng chung với app điểm danh.

---

## 2. NEVER — vi phạm là hỏng dự án

Đọc kỹ mục này trước khi viết bất kỳ dòng code nào.

1. **NEVER trả `correct_answer` hoặc `explanation` về client trong lúc làm bài.**
   Client mở DevTools là thấy hết. Đề chỉ được phục vụ qua Edge Function đã strip 2 cột này.
   Đúng y như vậy ở **chế độ luyện tập**: `practice-start` đi qua ĐÚNG cổng `fetchExamForClient`,
   không có lối lộ riêng nào. Cái luyện tập NỚI là gate `review_unlocked_at` ở §8 (ba điều kiện
   thay thế) — KHÔNG PHẢI cái NEVER này. NEVER #1 áp dụng y nguyên cho cả đường thi thật lẫn
   đường luyện tập.

2. **NEVER cho client query trực tiếp bảng `questions`.**
   RLS: deny all với `anon` và `authenticated`. Chỉ `service_role` (Edge Function) đọc được.

3. **NEVER tin timer phía client.**
   Client chỉ hiển thị. Deadline mỗi section do server tính từ `listening_started_at` / `reading_started_at` + duration + `stall_credit_seconds` + 30s grace.

4. **NEVER tin bất kỳ mốc thời gian nào do client gửi lên.**
   `answered_at` là client tự khai — chỉ dùng để hiển thị, KHÔNG dùng để chấm. Chấm điểm chỉ tin `server_synced_at` do server tự đóng dấu lúc nhận snapshot.

5. **NEVER để Storage bucket ở chế độ public.**
   Private bucket + signed URL. Bucket public = audio và ảnh đề lộ vĩnh viễn ra internet.

6. **NEVER commit nội dung đề vào Git.**
   `*.xlsx`, `/exam-source/`, `/seed/`, media files → `.gitignore` ngay từ commit đầu.
   Lộ vào history là lộ vĩnh viễn, xoá file sau cũng không cứu được.

7. **NEVER để `service_role` key rời khỏi Supabase Edge Function secrets.**
   Không trong repo, không trong biến môi trường frontend, không trong file `.env` bị commit nhầm.
   Key đó bypass toàn bộ RLS — rò một lần là NEVER #1 và #2 sụp cùng lúc. Đây là điểm sụp đổ duy nhất của cả mô hình bảo mật.

8. **NEVER tạo route public.**
   Không landing page, không trang liệt kê đề. Mọi route đều yêu cầu auth (GV) hoặc valid token (HS).
   Có **sáu** route không auth, và chúng KHÔNG phải ngoại lệ: `/j/:slug` (link lớp),
   `/t/:token` (làm bài), `/practice` (luyện tập thi), `/` (trang chủ học sinh — identity gate
   + sidebar), `/dictation` (luyện nghe điền từ), và `/history` (lịch sử luyện tập). Hai route
   đầu gác bằng một UUID không đoán được và không liệt kê được từ đâu cả — đó là loại credential
   duy nhất mô hình này có, vì học sinh không có tài khoản.

   `/practice`, `/`, `/dictation` và `/history` KHÁC HẲN hai route trên: chúng **KHÔNG có UUID
   nào gác cả.** Credential duy nhất là **họ tên trong roster** — đổi ra `identityToken` qua
   `practice-join`, TÁI DÙNG cho MỌI đề (khác `join-exam`, nơi mỗi đề một token riêng) và TÁI
   DÙNG giữa cả bốn route này (một token duy nhất trong localStorage, gate ở `/` chia sẻ cho cả
   `/practice`, `/dictation` lẫn `/history`). Ba thứ giữ nhóm route này ở mức chấp nhận được: (1)
   form nhập tên KHÔNG liệt kê, gợi ý hay autocomplete tên nào trong roster; (2) `noindex`; (3)
   chỉ đề mà GV CHỦ ĐỘNG bật `practice_enabled` mới lộ diện ở cả `/practice` lẫn `/dictation` —
   hai route dùng CHUNG một cờ gác, danh sách đề của `/dictation` luôn là tập con của
   `/practice`, không có điều kiện lọc riêng nào khác. **`/history` KHÔNG đi qua cờ
   `practice_enabled`** — nó liệt kê các lượt ĐÃ NỘP trong quá khứ, và tắt cờ đó không xoá quyền
   xem lại những lượt cũ (xem §9).

   Cái NEVER này cấm là trang ai cũng vào được mà không cần biết gì.

9. **NEVER tính điểm bằng `số câu đúng × 5`.**
   TOEIC dùng bảng quy đổi phi tuyến. Tra bảng `score_conversion`.

10. **NEVER phí thời gian vào disable right-click / chặn DevTools / chống screenshot.**
    Vô dụng, và làm phiền học sinh thật.

---

## 3. Hằng số TOEIC (bất biến — dùng làm validator)

| Part | Câu | Số câu | Options | Group | Media |
|------|-----|--------|---------|-------|-------|
| 1 | 1–6 | 6 | 4 | 1 câu/group | audio + **ảnh** |
| 2 | 7–31 | 25 | **3 (A/B/C)** | 1 câu/group | audio |
| 3 | 32–70 | 39 | 4 | 3 câu/group → 13 group | audio |
| 4 | 71–100 | 30 | 4 | 3 câu/group → 10 group | audio |
| 5 | 101–130 | 30 | 4 | 1 câu/group | — |
| 6 | 131–146 | 16 | 4 | 4 câu/group → 4 group | passage **hoặc** ảnh |
| 7 | 147–200 | 54 | 4 | thay đổi | passage **hoặc** ảnh |

Cột Media là thứ **bắt buộc**. **Ảnh được phép ở MỌI part** — Part 3/4 mấy câu cuối có
graphic ("Look at the graphic"), Part 6/7 mà layout email/form/bảng biểu mang nghĩa thì
crop ảnh là cách nhập đúng. Ảnh gắn theo GROUP nên ở Part 3/4 nó dùng chung cho cả 3 câu.

Ngược lại **audio CHỈ được ở Part 1–4**, và đó là ràng buộc cứng (CHECK
`question_groups_audio_listening_only`): vị trí audio quyết định timeline bài nghe (§6),
không chỉ là hiển thị.

- Listening (Part 1–4): 100 câu, **45 phút** (2700s)
- Reading (Part 5–7): 100 câu, **75 phút** (4500s)
- Điểm: mỗi section 5–495, tổng 10–990

**Part 1 và Part 2 hầu như không có text trên giấy** — nội dung nằm trong audio. Part 1 chỉ có ảnh, Part 2 chỉ có dòng "Mark your answer...".

---

## 4. Schema

```
exams
  id, title, created_by, is_published
  duration_listening (2700), duration_reading (4500)
  practice_enabled                         -- công tắc luyện tập, ĐỘC LẬP với is_published

question_groups          -- MỌI part đều đi qua bảng này, kể cả group 1 câu
  id, exam_id, part (1-7), order_index
  audio_url, audio_duration_seconds  -- MỘT FILE MỖI GROUP Listening (§6). NULL với Part 5-7
  image_url              -- nullable
  passages JSONB         -- array, đủ cho Part 7 double/triple passage
  transcript             -- nullable, chỉ lộ sau khi GV mở review — LỐI RA THỨ HAI: `dictation-start`
                          --   (chỉ Part 1-4 Listening, chỉ khi practice_enabled=true), xem §8

questions
  id, group_id, question_no (1-200)
  question_text
  option_a, option_b, option_c, option_d   -- option_d NULL với Part 2
  correct_answer, explanation              -- KHÔNG BAO GIỜ gửi về client khi đang thi

students                                   -- GV tạo tay, học sinh không tự đăng ký
  id, full_name, student_code, class_label   -- full_name LÀ thứ HS gõ để vào bài
  created_by, created_at

exam_links                                 -- GIẤY VÀO CỬA. Một link cho cả lớp
  id, exam_id
  slug UUID UNIQUE                         -- thứ nằm trong URL: /j/:slug
  label, class_label                       -- class_label set thì chỉ HS lớp đó vào được
  expires_at                               -- CHỈ gác việc VÀO, không phải hạn làm bài
  max_uses (1-200), uses                   -- phanh bắt buộc: endpoint ghi mở cho anon
  revoked_at                               -- CHẶN link (đảo được); KHÔNG xoá, bài đang làm vẫn sống
  created_at
  CHECK uses <= max_uses

exam_attempts
  id, exam_id, student_id
  link_id                                  -- link đã sinh ra lượt này; NULL với attempt cũ
  rejoin_count                             -- số lần nhập lại họ tên. Tín hiệu gian lận
  token UUID UNIQUE
  status: pending | in_progress | submitted | expired
  expires_at
  listening_started_at, reading_started_at -- deadline mỗi section tính từ đây
  submitted_at
  stall_credit_seconds  DEFAULT 0          -- bù mạng chập chờn, cap 180s
  review_unlocked_at                       -- GV mở đáp án; per-attempt, KHÔNG per-exam
  raw_listening, raw_reading, scaled_listening, scaled_reading, total_score

attempt_answers
  PK (attempt_id, question_id)
  selected
  answered_at        -- client tự khai, CHỈ để hiển thị
  server_synced_at   -- server tự đóng dấu, dùng để chấm và clamp
  is_correct         -- ghi lúc chấm; trang xem lại chỉ cần 1 join

score_conversion
  section, raw_correct, scaled             -- seed một lần

practice_identity_tokens                   -- luyện tập: đổi họ tên khớp roster lấy token
  token UUID UNIQUE
  student_id UNIQUE                        -- cái phanh: bảng không phình quá cỡ roster
  created_at, last_seen_at

practice_attempts                          -- BẢNG RIÊNG, KHÔNG phải cột `mode` trên exam_attempts
  id, exam_id (restrict), student_id (cascade)
  scope: full | part
  part                                     -- 1-7 nếu scope='part', NULL nếu 'full'
  self_timer_seconds                       -- HS tự chọn, KHÔNG cưỡng chế ở server
  started_at, submitted_at
  raw_correct, raw_total
  scaled_listening, scaled_reading, total_score  -- CHỈ khi scope='full' (CHECK)
  -- unique (student_id, exam_id, scope, coalesce(part,0)) WHERE submitted_at IS NULL
  --   → một lượt ĐANG DỞ cho mỗi (em, đề, scope, part); nộp rồi thì start lại = HÀNG MỚI

practice_answers
  PK (attempt_id, question_id)
  selected
  is_correct  NOT NULL                     -- khác attempt_answers: luyện tập KHÔNG có clamp
```

**Lý do mọi part đều dùng `question_groups`:** để code render không phải if-else theo từng part. Part 5 chỉ là group có 1 câu.

**Lý do `audio_url` nằm trên `question_groups`:** một file mỗi group Listening (§6). Part 1/2 mỗi group đúng 1 câu nên đó cũng là một-file-một-câu; Part 3/4 mỗi group 3 câu nên là một-file-một-đoạn-hội-thoại. Group là ĐỘ MỊN ĐÚNG — không có gì lặp, nên không có gì để không nhất quán. `audio_duration_seconds` bắt buộc khi có `audio_url` (CHECK ở DB): thiếu nó thì không tính được offset lúc resume.

**Lý do `review_unlocked_at` nằm ở `exam_attempts` chứ không phải `exams`:** cờ trên `exams` là bẫy — dùng lại đề cho lớp sau mà quên tắt là lộ đáp án ngay từ câu đầu. Đặt ở attempt thì GV bulk-update các attempt đã nộp, không có đường sai.

**Chế độ luyện tập dùng BA BẢNG RIÊNG, không phải cột `mode` trên `exam_attempts`.**
`exam_attempts` cõng clamp + grace 30s + `stall_credit_seconds` + cron auto-grade + trigger
`protect_submitted_attempt` (cấm xoá bài đã nộp ở mọi role). Luyện tập ngược lại hoàn toàn: làm
lại vô hạn, mất giữa chừng thì làm phát khác, không deadline server. Một cột `mode` nghĩa là
if-else rải rác ở nhiều chỗ — mỗi chỗ là một cơ hội để luyện tập rò vào đường thi thật.

**`practice_enabled` ĐỘC LẬP với `is_published` — hai cờ, hai cửa, không phải "và"/"hoặc".**
GV thường mở luyện tập cho đề CŨ đã hết chu kỳ thi thật (`is_published = false`) — đó là ca dùng
CHÍNH, không phải ngoại lệ. Đề đang mở thi thì KHÔNG nên bật luyện tập cùng lúc (xem §9), nhưng đó
là kỷ luật của GV, không phải ràng buộc DB.

**`practice_answers.is_correct` là `NOT NULL`**, khác hẳn `attempt_answers.is_correct` (nullable).
Luyện tập không có clamp nên không có khái niệm "chưa qua deadline" — mọi câu trong đúng phạm vi
(`scope`/`part`) đều được chấm ngay lúc nộp. `NULL` ở đây sẽ không mã hoá được trạng thái nào cả.

**Không có bảng `students` trong Supabase Auth.** Học sinh không có tài khoản. Định danh = hàng trong `students` + token trong `exam_attempts`. Chỉ GV có tài khoản Auth.

**Đường vào của học sinh — link là giấy vào cửa, token vẫn là credential phiên thi:**

```
/j/:slug ──nhập họ tên──> join-exam ──> token attempt ──> /t/:token
```

Hệ quả: **5 edge function thi, logic giờ, clamp, cron auto-grade và chấm điểm KHÔNG bị đụng.**
Phiên nào thấy mình đang sửa `start-attempt`/`sync-answers`/`submit-attempt`/`start-listening`/
`report-stall`/`grade_attempt` vì link lớp là đã đi chệch — dừng lại.

Khớp tên là **chính xác** (hạ chữ thường + gộp khoảng trắng, **KHÔNG bỏ dấu**): `unaccent` làm
"Hoà" khớp "Hoa", và ghép sai người là lỗi tệ nhất hệ thống này tạo ra được — em A làm bài, điểm
vào sổ em B, không ai phát hiện. Hai em cùng tên → **LỖI**, không đoán.

Hệ quả bảo mật: **nhập lại đúng tên = vào lại bài cũ, nên tên LÀ credential.** Trang `/j/:slug`
tuyệt đối KHÔNG liệt kê, gợi ý hay autocomplete tên nào. `rejoin_count` là tín hiệu duy nhất về
việc có người gõ tên em này ở máy khác.

**Lý do khoá `unique (link_id, student_id)` chứ không phải `(exam_id, student_id)`:** trigger
`protect_submitted_attempt` chặn xoá bài đã nộp ở **mọi role, kể cả `service_role`**. Khoá theo ĐỀ
thì em nào nộp rồi là **vĩnh viễn không thi lại được** và GV không có đường cứu. Khoá theo LINK thì
cho thi lại = tạo link mới. Đây là lý do duy nhất khiến việc bỏ đường "sinh link từng em" không mất
năng lực nào.

**Thi lại: GV tạo LINK MỚI cho cùng đề.** Em đó nhập tên trên link mới → attempt mới, bài cũ còn
nguyên. Không có nút "sinh attempt" nào nữa, và đừng dựng lại: hai đường ghi cùng một bảng là hai
luật `expires_at` sẽ trôi khỏi nhau. Đừng cho học sinh tự bấm làm lại.

---

## 5. Pipeline nhập đề

```
PDF sách → AI extract từng trang → Excel (2 sheet) → validator → import → DB
                └── HOÃN ở v1 ──┘
```

**Phạm vi v1: nhập tay 1 đề vào Excel. Chỉ xây validator + importer, KHÔNG xây AI extract.**
Lý do: chứng minh toàn bộ luồng thi chạy được trước, rồi mới tự động hoá phần tốn công (~3–6h người/đề). Đừng xây tool cho một quy trình chưa biết đúng hay sai. Phần "Quy tắc extract" bên dưới là ghi chú cho v2.

**Hai đường nhập, cùng một parser + validator:**
- **Trang web** `/teacher/exams/new` — tải file mẫu, chọn .xlsx + thư mục media, đối chiếu với hằng số §3, báo lỗi kèm số dòng Excel, rồi ghi. File Excel KHÔNG được lưu ở đâu cả; chỉ media lên bucket.
- **Dòng lệnh** `npm run import:exam` — vẫn là đường đi cho remote (`--remote`), và là đường duy nhất chạy `ffprobe`. Trang web đo độ dài audio bằng bộ giải mã của trình duyệt, cùng phép làm tròn LÊN.

Trang web KHÔNG phải form gõ 200 câu: Excel là công cụ soạn đề. Việc của trang đó là ba thứ Excel không làm được — đối chiếu hằng số, báo lỗi có số dòng, và đưa media lên bucket. Sửa nội dung thì sửa trong Excel rồi đọc lại.

### Template Excel

**Sheet `Groups`:** `group_key, part, order, audio_file, image_file, passage_1, passage_2, passage_3, transcript`

**Sheet `Questions`:** `group_key, question_no, question_text, opt_a, opt_b, opt_c, opt_d, answer, explanation`

`group_key` (G001, G002...) là khoá tạm nối 2 sheet.

### Quy tắc extract
- Xử lý **từng trang một**, không tống cả sách vào một request
- Prompt bắt buộc trả **JSON thuần**, schema cố định, không markdown fence
- **Chỗ nào không đọc rõ → trả `null`, cấm suy đoán.** Importer highlight mọi ô null để sửa tay
- **Part 1 và Part 7 → crop thành ảnh**, đừng OCR. Layout của email/form/bảng biểu mang nghĩa, OCR ra text là mất
- **Bảng đáp án cuối sách: OCR riêng, đối chiếu 2 lần.** Sai 1 ô là hỏng đề, validator không bắt được loại lỗi này

### Validator (chạy trước khi ghi DB, all-or-nothing trong transaction)
- Số câu liên tục 1→200, không thiếu, không trùng
- Số câu mỗi part khớp bảng ở mục 3
- Số group mỗi part khớp bảng ở mục 3
- `answer` ∈ {A,B,C,D}; Part 2 thì ∈ {A,B,C} và `opt_d` phải NULL
- Mọi file media được tham chiếu đều tồn tại
- Fail → báo lỗi kèm số dòng, không ghi gì cả

---

## 6. Audio

### Chuẩn bị — MỘT FILE MỖI GROUP LISTENING
Cắt file CD thành **một file cho mỗi group**, không phải 4 file theo part và không phải 1 file 45 phút:

| Part | Group | File | Nội dung mỗi file |
|------|-------|------|-------------------|
| 1 | 6 | 6 | 1 câu |
| 2 | 25 | 25 | 1 câu |
| 3 | 13 | 13 | 1 đoạn hội thoại (3 câu) |
| 4 | 10 | 10 | 1 đoạn độc thoại (3 câu) |
| | **54** | **54** | |

**Khoảng nghỉ để trả lời nằm TRONG file.** Cắt kèm cả đoạn im lặng, đúng như băng gốc. Không có hằng số "nghỉ N giây" ở đâu trong code — một con số như vậy phải đoán đúng cho cả 4 part, và đoán sai thì lệch dồn tới cuối bài.

```bash
ffmpeg -i input.mp3 -ac 1 -b:a 64k output.mp3
```
Mono 64kbps ≈ 21 MB / đề. Thừa sức cho speech.

**Vì sao không phải 4 file theo part:** với một dòng liền, app chỉ biết một con số offset — nó KHÔNG biết khi nào chuyển sang câu kế tiếp, nên phải hiện cả 100 câu và để học sinh tự dò theo băng. Mất chỗ là mất luôn, giữa bài thi. Một file mỗi group thì biên giữa các câu nằm trong DỮ LIỆU: hết file là hết nhóm câu đó.

### Phát — LIỀN MẠCH, HIỆN TỪNG NHÓM CÂU
Học sinh bấm **Bắt đầu một lần duy nhất**. 54 file nối tiếp tự động. Giống băng thi thật.

- **Chỉ hiện nhóm câu của đoạn ĐANG PHÁT** — 1 câu ở Part 1/2, 3 câu ở Part 3/4. Hết đoạn thì tự sang nhóm kế tiếp.
- **Không có nút start riêng cho từng part hay từng câu.** Không có `current_part` / `part_started_at` trong schema — chỉ cần `listening_started_at`.
- Nút "Bắt đầu" chính là user gesture để qua autoplay policy của trình duyệt. **Đừng để logic nào tự `play()` trước khi học sinh bấm.**
- Preload đoạn kế tiếp trong lúc đang phát đoạn trước. Màn hình chờ chỉ chờ đoạn ĐẦU (vài chục KB), không chờ 21 MB.
- Không tua, không tạm dừng. Ẩn hẳn native controls. (Trang **xem lại** thì ngược lại — bật `controls`, xem §8.)

### Resume sau reload
Server tính offset = `now - listening_started_at`, client suy ra **đang ở đoạn nào, giây nào** bằng cách cộng dồn độ dài các đoạn theo thứ tự `(part, order_index)`, rồi seek tới đó. Không quay lại được.

Vẫn CHỈ MỘT con số: khoảng nghỉ nằm trong file nên timeline là phép nối thuần — không cần thêm cột nào.
Vì audio neo theo wall-clock server, mạng chập chờn làm học sinh mất thời gian oan → dùng **stall credit**:

- Client bắn sự kiện `stalled` khi audio buffer đói.
- Server cộng bù vào `stall_credit_seconds`, **cap cứng 180s** cho cả section.
- Đủ cứu mạng chập chờn, không đủ để lạm dụng.

### Signed URL
- **TTL 3 giờ** (full test 2 tiếng, cần dư)
- **Sinh cả 54 URL trong MỘT lời gọi `createSignedUrls`** lúc `start-attempt` (chung với ảnh), giữ trong session state.
  Sinh lại mỗi render → query string đổi → cache bust → tải lại từ đầu.

### Chi phí (quy mô hiện tại)
- Storage: cố định, ~21 MB/đề, 50 đề ≈ 1 GB
- Egress: **nhân theo lượt làm bài**, 30 hs × 21 MB = 630 MB/buổi → ~1.3 GB/tháng

Con số vụn, free tier phủ hết. Dùng Supabase Storage. Chuyển R2 sau nếu quy mô lớn (chỉ đổi hàm sinh URL, không đụng schema).

Vì thi tại nhà, 630 MB rải ra trên 30 đường mạng riêng chứ không dồn vào một đường wifi phòng thi. Không có burst.

**Không dùng Google Drive:** không hỗ trợ Range request đàng hoàng (resume/seek sập), có quota chống lạm dụng, link không hết hạn, trả HTML interstitial thay vì bytes.

**Luyện tập tái dùng `useSequentialAudio`, offset CLIENT.** Không có đồng hồ server nên không
`stall_credit`, không resume-by-offset — offset tính từ lúc chính trình duyệt bắt đầu phát.

---

## 7. Lưu đáp án và đồng bộ

**localStorage là nơi làm việc. Server nhận snapshot thưa. Không ghi từng câu lên server.**

### Client
- Mỗi lần chọn đáp án → ghi ngay vào `localStorage`. Thao tác tức thì, không chờ mạng.
- **Dùng `localStorage`, KHÔNG dùng `sessionStorage`** — sessionStorage chết khi đóng tab.
- **KHÔNG dùng TanStack Query cho đường đi này.** Nguồn sự thật của đáp án là localStorage, không phải server cache — đúng thứ TanStack Query sinh ra để quản lý. Đưa nó vào đây là lệch phạm trù: hoặc phải chống lại nó, hoặc phải bypass nó. Thêm nữa `sendBeacon` (dùng ở `beforeunload`) không phải promise nên không khớp mô hình mutation.
- Rào bằng cấu trúc, không rào bằng kỷ luật: `QueryClientProvider` nằm trong subtree `/teacher` → route thi **không chạm được** TanStack Query, không ai ở phiên sau "cải thiện" `sync-answers` thành `useMutation` được.
- F5 / mở lại tab: khôi phục tức thì từ localStorage, không đợi round-trip.
- localStorage chỉ chứa lựa chọn của chính học sinh, **không chứa `correct_answer`** → không vi phạm NEVER #1.

### Đẩy snapshot
Gửi **toàn bộ map đáp án** (không phải delta) qua Edge Function `sync-answers` khi:

| Trigger | Ghi chú |
|---------|---------|
| Mỗi **120 giây** | Nhịp nền, không phụ thuộc sự kiện |
| Chuyển section | Listening → Reading |
| `visibilitychange` → hidden | Học sinh chuyển tab |
| `beforeunload` | Đóng tab chủ động |
| Submit | Lần cuối |

~60 lần/HS ≈ 1800 invocation/buổi. Xấu nhất mất 2 phút bài làm.

**`beforeunload` không đáng tin tuyệt đối** — trình duyệt crash hoặc bị kill thì không bắn. Đó chính là lý do vẫn giữ nhịp 120s chứ không chỉ dựa vào sự kiện.

### Server
- `sync-answers` upsert theo PK `(attempt_id, question_id)` → **idempotent**, gửi lại cùng batch 2 lần cho cùng kết quả.
- Tự đóng dấu `server_synced_at`. Bỏ qua `answered_at` do client khai (NEVER #4).

### Hết giờ / bỏ dở — CLAMP, không REJECT
- Submit muộn **vẫn nhận**, chỉ chấm câu có `server_synced_at` trước deadline + 30s grace.
- **Cron auto-grade**: quét attempt quá hạn còn `in_progress`, tự chấm phần đã sync, chuyển `status = submitted`.
- Học sinh sập máy giữa chừng vẫn có điểm cho phần đã làm. Reject = mất trắng 2 tiếng, không chấp nhận.

---

## 8. Xem lại sau khi nộp

| Nộp xong thấy ngay | Chỉ thấy khi GV mở `review_unlocked_at` |
|---|---|
| Điểm quy đổi Listening / Reading / tổng | `correct_answer` |
| Số câu đúng mỗi part | `explanation` |
| | `transcript` |

GV mở review **sau khi cả lớp đã nộp**. Nếu mở ngay, em nộp sớm có đáp án đầy đủ trong tay khi lớp còn đang thi.

**Ở chế độ luyện tập, `review_unlocked_at` KHÔNG được dùng — ba điều kiện khác thay thế nó:**
`practice_enabled` (đúng lúc mở lượt) + `submitted_at` (đóng dấu TRONG chính lời gọi
`practice-submit`) + **lọc theo scope** (`filterToParts` — chỉ trả đáp án của đúng phần đã
luyện, không phải cả đề). Thiếu điều kiện thứ ba là hỏng nặng nhất có thể xảy ra: luyện Part 5
mà nhận đáp án cả 200 câu. Đây là gate của **§8 được nới cho luyện tập** — KHÔNG PHẢI NEVER #1
(NEVER #1 vẫn đúng y nguyên cho cả hai đường, xem §2).

**`/history/:attemptId` (lịch sử luyện tập, phase 04) dùng CHUNG cổng với `practice-submit`,
NHƯNG bỏ điều kiện đầu.** `practice-history?action=detail` gọi thẳng `buildPracticeReviewPayload`
+ `filterToParts` (qua `_shared/practice-review-payload.ts`) — không có lối lộ riêng nào, nên
điều kiện `submitted_at` + lọc theo scope vẫn giữ nguyên y hệt. Khác biệt DUY NHẤT: **KHÔNG kiểm
`practice_enabled`.** Tắt cờ đó chỉ ẩn đề khỏi `practice-hub` (chặn luyện MỚI), KHÔNG xoá quyền
xem lại các lượt ĐÃ NỘP trước đó — học sinh giữ quyền xem điểm + đáp án + giải thích của mọi lượt
đã hoàn thành, vĩnh viễn, bất kể GV sau đó tắt cờ hay không (quyết định SẢN PHẨM đã chốt ở Phase
2, nhắc lại ở §9). Gate còn lại là quyền sở hữu: `studentId` LUÔN suy từ `identityToken`
(`resolveIdentity`), KHÔNG BAO GIỜ từ body — lượt của em khác trả 403 gộp (`rejectIdentity()`),
client hiện thông báo tại chỗ, KHÔNG xoá token, KHÔNG đá về form nhập tên.

**`/dictation` (luyện nghe điền từ) nới §8 THÊM MỘT LẦN NỮA — cho `transcript`, KHÔNG PHẢI
NEVER #1.** Edge Function `dictation-start` trả transcript của group Listening (Part 1-4) NGAY LÚC
MỞ, không cần nộp gì cả — khác hẳn cơ chế "nộp xong mới thấy" ở bảng trên. Chấp nhận được vì gate
của nó tách biệt hoàn toàn: `practice_enabled=true` + token định danh trong roster + CHỈ Part 1-4 —
cùng ba điều kiện loại với luyện tập thường, không phải NEVER #1 bị phá. Bằng chứng: `dictation-start`
**không đọc bảng `questions` một lần nào** (chỉ `question_groups.transcript`/`audio_url`), nên
`correct_answer`/`explanation` không có bề mặt nào tồn tại trong function đó để mà lộ.

Hệ quả kỹ thuật: `dictation-start` **cố ý KHÔNG gọi** `assertNoSecretsInPayload`
(`_shared/assert-no-secrets.ts`) — hàm đó chặn cứng key `transcript` (cùng nhóm
`correct_answer`/`explanation`), gọi vào sẽ crash 500 toàn bộ response. Thấy function này "thiếu"
lưới an toàn quen thuộc rồi thêm `assertNoSecretsInPayload` vào là sai — đọc comment đầu
`supabase/functions/_shared/dictation-payload.ts` trước khi động vào file đó.

---

## 9. Cấu hình bắt buộc

- [ ] **Repo GitHub: PRIVATE ngay từ commit đầu.** Private repo miễn phí. Đổi public → private KHÔNG xoá được history đã bị clone/index
- [ ] `.gitignore` chặn `*.xlsx`, `*.pdf`, `/exam-source/`, `/seed/`, media, `.env*` — **từ commit #1**
- [ ] `gitleaks` pre-commit hook
- [ ] Supabase Auth: **tắt đăng ký tự do**. Chỉ có tài khoản GV. Học sinh không có tài khoản
- [ ] Storage bucket: **private**
- [ ] `robots.txt` + `noindex` (lớp phòng thủ phụ, không phải chính)
- [ ] **Vercel preview deploy: TẮT HẲN**, không chỉ đặt mật khẩu. Preview URL là public
- [ ] `service_role` key chỉ nằm trong Supabase Edge Function secrets
- [ ] **Mỗi link lớp phải có `max_uses` và `expires_at`** — đó là hai cái phanh duy nhất của một
      endpoint ghi mở cho `anon`. Trang GV tự điền `max_uses` theo lớp; đừng nới lên cho "chắc"
- [ ] Sau kỳ thi: `is_published = false` **VÀ chặn hết link**. Hai công tắc, không phải một — đề
      đóng lại mà link còn sống thì lần mở đề sau là link cũ vào được ngay.
      Chặn **đảo được** (nút *Mở lại* gỡ chặn + gia hạn, giữ nguyên slug), nên không có lý do
      gì để bỏ qua bước này cho tiện: buổi sau dùng lại đúng link đã phát cho lớp
- [ ] Sau kỳ thi: signed URL cũ tự chết theo TTL
- [ ] **Đề đang MỞ THI (`is_published = true`) KHÔNG được bật `practice_enabled`.** Hai chế độ
      chồng lên nhau cùng lúc là hai nguồn đề chạy song song, dễ gây hiểu lầm việc nào đang tính
      điểm thật. Trang GV cảnh báo lúc bấm bật + hiện badge ở danh sách đề, nhưng công tắc cuối
      cùng vẫn là GV
- [ ] Sau kỳ thi, bật `practice_enabled` cho đề vừa đóng là việc **BÌNH THƯỜNG, không phải rủi
      ro** — đó chính là ca dùng CHÍNH của chế độ luyện tập
- [ ] **`practice_enabled` giờ mang thêm một hệ quả: bật lên cũng lộ transcript Listening (Part 1-4) qua
      `/dictation` cho MỌI học sinh cầm token định danh** (token đó sống vĩnh viễn, dùng chung
      mọi đề, không hết hạn — `practice_identity_tokens`). Câu cảnh báo ở `practice-toggle.tsx`
      (trang sửa đề) đã nhắc rõ cả hai hệ quả — đáp án/giải thích VÀ transcript — không phải chỉ
      hệ quả cũ
- [ ] **Tắt `practice_enabled` KHÔNG ảnh hưởng các lượt đã nộp trước đó, chỉ chặn việc bắt đầu
      lượt luyện MỚI** (quyết định đã chốt ở Phase 2, `practice-history/detail-action.ts`). Học
      sinh vẫn xem được điểm, đáp án, giải thích của mọi lượt đã nộp qua `/history` (phase 04),
      vĩnh viễn, kể cả sau khi GV tắt cờ hoặc đề đã đóng hẳn — đừng bàn lại thành "nên chặn luôn
      xem lại khi tắt cờ", đó không phải một gate bị quên

---

## 10. Thứ tự triển khai

Bước 1–3 quyết định sống còn. **Xong bước 5 là đã có một bài thi Reading-only hoàn chỉnh, chấm được điểm** — tổ chức thi thử thật với lớp được ngay, trước khi động vào audio.

| # | Việc | Verify |
|---|------|--------|
| 1 | Schema + RLS + bảng `students` + seed `score_conversion` | Dùng anon key query `questions` → phải rỗng/lỗi |
| 2 | Excel importer + validator (đề nhập tay) | Import 1 đề thật, đếm đủ 200 câu, số group khớp |
| 3 | Edge function `start-attempt` | grep response JSON, không được có chuỗi `correct_answer` |
| 4 | UI Reading (Part 5–7) + localStorage + `sync-answers` | Làm hết 100 câu, F5 không mất đáp án; kill tab rồi mở máy khác vẫn còn bài tới snapshot gần nhất |
| 5 | `submit-attempt` + chấm + clamp + cron auto-grade | Giả lập quá giờ → clamp đúng, không mất bài. Giả lập bỏ dở → cron chấm được phần đã sync |
| 6 | Audio Part 1–4: liền mạch, resume-by-offset, stall credit | Reload giữa Part 3 → resume đúng giây, không tua được |
| 7 | Trang GV: CRUD `students` + link lớp (tạo/chặn/mở lại/xoá, cap + hạn riêng từng link) | 1 link, 30 em nhập tên vào đồng thời, cap chặn em thứ 31. Chặn giữa buổi → em đang làm vẫn nộp được. Mở lại → **cùng slug** sống lại, không phải link mới |
| 8 | Trang kết quả + xem lại (review unlock per-attempt) | Đáp án chỉ lộ khi GV bấm mở, không phải chỉ vì `status = submitted` |
| 9 | Sửa đề đã nhập (`/teacher/exams/:id/edit`) | Đề đang mở → không sửa được, kể cả gọi thẳng function. Đổi đáp án → điểm KHÔNG đổi tới khi GV bấm chấm lại |
| 10 | Chế độ luyện tập (`/practice`, 4 Edge Function, 3 bảng riêng — §4/§8) | Luyện Part 5 nhận ĐÚNG 30 câu (không phải 200), ở cả `practice-start` lẫn `practice-submit`. Tắt `practice_enabled` giữa lúc đang làm dở → vẫn nộp được |
| 11 | Công cụ cắt trang PDF cho GV (`/teacher/tools/pdf-cutter`, chạy hoàn toàn client-side) | Cắt một khoảng từ PDF thật → tải về đúng số trang, đúng nội dung. DevTools Network **gần như trống**: 2 request `.woff2` từ chính dev server (font đậm tải lần đầu render chữ, cùng nguồn gốc app) là bình thường — chỉ soi nếu thấy request tới nơi khác `localhost`/domain của app |
| 12 | Shell gốc `/` (identity gate + sidebar) + `/dictation` (luyện nghe điền từ, Edge Function `dictation-start` — §4/§8) | Xoá localStorage → `/` hỏi tên; `/practice` bookmark thẳng vẫn chạy, không bị hỏi tên lại; `/t/:token` **KHÔNG** bị hỏi tên. Luyện một đoạn Part 3 → payload `dictation-start` có `transcript`, không có `correct_answer`. Tắt `practice_enabled` giữa lúc học sinh đang xem `/dictation` → thông báo tại chỗ, KHÔNG bị đá về `/` |
| 13 | Lịch sử luyện tập học sinh (`/history`, `/history/:attemptId`, tab "Lịch sử" trong `/practice/:examId`, Edge Function `practice-history` — §4/§8/§9) | `/history` liệt kê mọi lượt của đúng em đang định danh, mới nhất trên đầu; lượt bỏ dở mờ + không bấm được. Bấm một lượt đã nộp → `/history/:attemptId` hiện đáp án đúng phạm vi đã luyện. Đổi `attemptId` trong URL sang lượt của em khác → thông báo từ chối tại chỗ, KHÔNG đá về form nhập tên. Tắt `practice_enabled` giữa lúc HS đang xem `/history` → vẫn xem bình thường (§9) |

### Link lớp — đường "sinh link từng em" ĐÃ BỎ

Bước 7 từng là "chọn N học sinh → sinh N attempt sẵn, mỗi em một link". Đường đó **không còn**, và
đừng dựng lại: một link `max_uses = 1` làm được đúng việc đó mà không cần một đường ghi thứ hai vào
`exam_attempts`. `useCreateAttempts` và `EXPIRY_PRESETS` đã rời khỏi `use-attempts.ts` vì vậy.

Lý do đầy đủ ở quyết định #4 và #6 trong
[biên bản brainstorm](plans/reports/brainstorm-260805-1422-class-join-links.md) — đọc trước khi sửa.

**`join-exam` là function DUY NHẤT `anon` tạo được hàng mới qua.** Phanh KHÔNG nằm ở
`verify_jwt`: nó nằm ở `max_uses` + `expires_at` + `revoked_at` + `is_published`, tất cả bên trong
RPC `join_exam_link` — một transaction, `for update` trên hàng link. Function chỉ dịch mã lỗi ASCII
sang tiếng Việt; **đừng thêm kiểm nghiệp vụ vào nó** (kiểm hai nơi thì hai nơi sẽ lệch, và bản lệch
sẽ là bản không ai test).

**Thứ tự các bước trong `join_exam_link` LÀ tính đúng, không phải chuyện sắp xếp cho gọn:** resume
kiểm TRƯỚC cap (bằng không lớp đủ 30/30, một em reload mất localStorage là bị chặn khỏi chính bài
mình đang làm), và attempt sống của cùng ĐỀ tìm trước attempt của cùng LINK (bằng không rút link
giữa buổi là cả lớp nhận bài trắng).

### Sửa đề — hai điều dễ làm sai

**`edit-exam?action=read` là LỐI RA THỨ HAI của `correct_answer`**, bên cạnh `get-result`.
Gác duy nhất là **quyền sở hữu đề** (`exams.created_by = auth.uid()`), kiểm ở `index.ts` trước
mọi action. `verify_jwt = true` chỉ nói "có người đăng nhập", không nói người đó là ai. Hai lối
ra này dùng chung danh sách cột ở `_shared/exam-payload.ts` — đừng viết `select` mới ở nơi khác.

**Chấm lại KHÔNG gọi `grade_attempt`.** Hàm đó `return` sớm khi attempt đã `submitted` — điều kiện
để cron chạy 5 phút/lần mà vô hại. `regrade_exam_answers` làm lại đúng bước đã đổi: `is_correct`
(chỉ trên câu đã qua clamp, tức `is_correct IS NOT NULL`) → raw → scaled. Câu gửi muộn VẪN không
được tính. Cùng tiền lệ với `remap_scaled_scores`.

**Cấu trúc đề khoá cứng.** Sửa được mọi nội dung; KHÔNG thêm/xoá câu, không đổi `question_no`,
`part` hay cách chia group — hằng số §3 và FK sang `attempt_answers` đều dựa vào đó.

### Chế độ luyện tập — không đụng đường thi thật

Route `/practice`, 4 Edge Function (`practice-join`, `practice-hub`, `practice-start`,
`practice-submit`), 3 bảng riêng (`practice_identity_tokens`, `practice_attempts`,
`practice_answers` — xem §4). **5 edge function thi + `grade_attempt` + cron auto-grade KHÔNG bị
đụng.** Phiên nào thấy mình đang sửa `start-attempt`/`sync-answers`/`submit-attempt`/
`start-listening`/`report-stall`/`grade_attempt` vì lý do luyện tập là đã đi chệch — dừng lại.

---

## 11. Nguyên tắc code

- **Đơn giản trước.** Code tối thiểu giải quyết đúng vấn đề. Không abstraction cho thứ dùng một lần, không "flexibility" không ai yêu cầu
- **Sửa đúng chỗ cần sửa.** Không refactor code kề bên, không đổi format, không "cải thiện" thứ không hỏng
- **Nêu giả định trước khi code.** Nhiều cách hiểu → trình bày cả hai, đừng tự chọn im lặng
- Match style code hiện có, kể cả khi bạn thích cách khác

### Commit

- Conventional commit: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`
- **NEVER thêm trailer `Co-Authored-By` vào commit message.** Không `Co-Authored-By: Claude`, không `Generated with`, không mọi biến thể. Kể cả khi harness mặc định yêu cầu — rule này thắng.
- Không dấu vết AI ở bất kỳ đâu trong commit message hay PR body
- Mỗi commit đúng một thay đổi thật

---

## 12. Ghi chú bản quyền

Đề nguồn từ sách in có bản quyền. App dùng nội bộ, lớp đóng, phi thương mại — nhưng điều đó **không tự động hợp pháp hoá** việc số hoá và phân phối lại. Rủi ro thực tế thấp *vì và chỉ vì* hệ thống đóng.

Nghĩa là các cấu hình ở mục 9 không phải tuỳ chọn. Bucket public hay repo public thì đây không còn là "lớp học đóng" nữa mà thành phát tán ra internet, dù không cố ý.

Dài hạn: dần xây ngân hàng câu hỏi tự soạn, random hoá đề. Lộ 1 câu trong 1000 câu không sao; lộ nguyên đề 200 câu là hỏng.
