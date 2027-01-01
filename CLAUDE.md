# CLAUDE.md — TOEIC Practice Platform

Hướng dẫn cho AI assistant làm việc trong repo này.

---

## 1. Bối cảnh

Web app quản lý kho đề TOEIC full test (200 câu, có audio) để **học viên tự luyện tập** tại nhà. Ba role lồng nhau:
**admin** (một người: kho đề, tài khoản, mọi lớp) ⊃ **teacher** (lớp và học viên của mình) ⊃ **student** (tự luyện tập). App không còn tổ chức thi thử có tính điểm chính thức — không hạn giờ vào cửa, không link lớp, không
"kỳ thi" nào để đóng lại sau khi xong.

Luồng chính:
1. Admin import đề từ file Excel + upload media, gắn tag (TOEIC, ETS 2020…2026) để phân loại
2. Học sinh đăng nhập bằng tài khoản ĐƯỢC CẤP (Google hoặc email + mật khẩu), phiên giữ trên máy, dùng cho mọi đề.
   Không ai tự đăng ký được
3. Học sinh tự chọn: làm cả đề (đếm ngược cứng 120 phút) hoặc luyện theo Part (không giới hạn hoặc preset
   15/30/45/60 phút), hoặc luyện nghe điền từ (dictation) theo từng đoạn hội thoại
4. Chấm điểm ngay lúc nộp; xem đáp án, giải thích, transcript **tự do bất cứ lúc nào**; giáo viên theo dõi
   tiến độ của lớp mình và lịch sử từng em. Admin tạo giáo viên, giáo viên tự tạo lớp và cấp tài khoản cho học viên
5. Giáo viên (lớp mình) hoặc admin (mọi lớp) giao đề hay sổ từ có hạn cho lớp; học viên thấy ở trang chủ. Quá hạn vẫn làm
   được, chỉ ghi "Trễ" — KHÔNG phải kỳ thi, không khoá gì

**Không thương mại hoá. Không public. Không đăng ký tự do.** App chỉ GHI LẠI học phí của lớp cho giáo viên theo dõi: không bán quyền vào
app, không thu tiền qua app, còn nợ học phí KHÔNG khoá gì.

### Tech stack
- React 18 + Vite
- Tailwind CSS + shadcn/ui
- Supabase (Postgres + Edge Functions). **Mọi người dùng đều có tài khoản Auth được cấp** (admin hoặc giáo viên)
- Media (audio + ảnh đề): **Backblaze B2** qua S3 API; local dùng S3 protocol của Supabase local (§6)
- **TanStack Query — CHỈ trong phần quản lý (`/admin`, `/classes`, `/students`).** `QueryClientProvider` đặt trong `routes/staff/staff-app.tsx`, KHÔNG đặt ở app root. Xem §7 để biết lý do
- Deploy: **Vercel** (preview deploy tắt hẳn)
- Font: Montserrat

Dự án **đứng riêng**, DB riêng, không dùng chung với app điểm danh.

---

## 2. NEVER — vi phạm là hỏng dự án

Đọc kỹ mục này trước khi viết bất kỳ dòng code nào. **So với bản trước khi chuyển sang luyện tập: NEVER "không
trả đáp án lúc đang thi", NEVER "không tin timer client", NEVER "không tin mốc thời gian client" cũ, cùng gate
`review_unlocked_at` của §8 cũ, đã BỎ HẲN — không phải quên, mà là quyết định SẢN PHẨM có chủ đích (mã A3, xem
[biên bản brainstorm](plans/reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)): không còn "đang thi"
để bảo vệ công bằng giữa các thí sinh, học viên đã định danh xem đáp án/giải thích/transcript tự do. Đọc §8 để
biết cơ chế thay thế.**

1. **NEVER để `service_role` key rời khỏi Supabase Edge Function secrets.**
   Không trong repo, không trong biến môi trường frontend, không trong file `.env` bị commit nhầm.
   Key đó bypass toàn bộ RLS — rò một lần là NEVER #2 sụp ngay theo. Đây là điểm sụp đổ duy nhất của cả mô hình bảo mật.
   **`MEDIA_S3_SECRET_ACCESS_KEY` (key bucket B2) cùng luật:** chỉ ở Edge Function secrets và file env đã gitignore
   (`.env.db-remote`, `supabase/functions/.env`), KHÔNG BAO GIỜ có tiền tố `VITE_`, không xuất hiện trong `src/`
   (`verify:client-key` chặn). Rò key đó = đọc/ghi/xoá được toàn bộ media đề, NEVER #3 sụp theo.

2. **NEVER cho client (`anon`/`authenticated`) query trực tiếp bảng `questions`/`question_groups`.**
   RLS: deny all. Mọi lần đọc đề — kể cả đọc để LỘ đáp án theo A3 — đều phải qua Edge Function có gate
   (JWT của học viên + `is_disabled`), KHÔNG BAO GIỜ qua PostgREST thẳng. A3 nới CÁI GÌ được trả về, không nới
   AI hay BẰNG CÁCH NÀO được đọc.

3. **NEVER để bucket media ở chế độ public.**
   Bucket B2 private + presigned URL S3 (§6). Bucket public = audio và ảnh đề lộ vĩnh viễn ra internet. Bucket
   Supabase `exam-media` cũ trên remote (giữ làm đường rollback) cũng vẫn private tới khi xoá.

4. **NEVER commit nội dung đề vào Git.**
   `*.xlsx`, `/exam-source/`, `/seed/`, media files → `.gitignore` ngay từ commit đầu.
   Lộ vào history là lộ vĩnh viễn, xoá file sau cũng không cứu được.

5. **NEVER tạo route public, và NEVER bật đăng ký tự do.**
   Không landing page, không trang liệt kê đề công khai. Mọi route đều sau `RequireSession` (`features/auth`). Học sinh có
   **năm** nhóm route: `/`, `/practice*`, `/dictation*`, `/history*`, `/vocab*`; giáo viên dùng CHÍNH khung đó, thêm
   `/classes*` và `/students/:id*` (lớp và học viên của mình). Admin ở `/admin/*` (tổng quan, đề, người dùng, bài giao, quy đổi điểm, học phí ở `/admin/tuition`, thống kê "Học tập" ở `/admin/practice`, mọi lớp);
   đăng nhập xong vào `/admin` (trang Tổng quan) nhưng vẫn mở được `/`. `/admin/students` chuyển sang `/admin/users?role=student`. `/teacher/*` chỉ còn là chuyển hướng link cũ sang `/admin/*`.
   Lớp chặn THẬT nằm ở server: `enable_signup = false` (Google email lạ → `signup_disabled`), `resolveIdentity()` cho
   function học viên, `requireRole()` cho function quản lý.

   Các cổng theo đề: `is_disabled = false` mới lộ diện đề đó ở `/practice` VÀ `/dictation` — hai route dùng CHUNG một cờ,
   danh sách đề của `/dictation` luôn là tập con của `/practice`. **`/history` và `/dictation/history` KHÔNG đi qua cờ
   `is_disabled`** — chúng liệt kê các lượt ĐÃ NỘP trong quá khứ, và tắt cờ đó không xoá quyền xem lại những lượt cũ (xem
   §8/§9). **`/vocab*` cũng KHÔNG qua `is_disabled`** — sổ từ là ghi chú của chính học viên (câu ngữ cảnh là snapshot ≤ 300
   ký tự chép từ màn xem lại), ẩn đề chỉ ẩn link "Mở đề" của thẻ, không xoá thẻ.
   Sổ dùng chung (`/vocab/books*`, admin nhập ở `/admin/vocab-books`) có cờ riêng `vocab_books.is_hidden`, không theo đề.
   Nội dung sổ và đề là của hệ thống: chỉ admin nhập, NEVER xuất ra Excel cho bất kỳ ai.

6. **NEVER dùng họ tên làm credential, và NEVER để lộ danh sách tài khoản.** Đường "gõ tên để vào" đã gỡ hẳn, đừng khôi
   phục. Form đăng nhập báo MỘT câu chung cho sai email lẫn sai mật khẩu. Chặn dò mật khẩu chỉ còn giới hạn của Supabase
   Auth (150 lần/5 phút/IP) cộng mật khẩu do `manage-users` tự sinh (body kèm mật khẩu → 400) — đừng cho đặt mật khẩu yếu. Mật khẩu vừa sinh hiện
   MỘT lần cho admin, không lưu, không log.

7. **NEVER lấy `studentId` từ body request.**
   Luôn suy từ JWT qua `resolveIdentity(admin, req)`. Lượt/tab đáp án của em khác → 403 gộp
   (`rejectIdentity()`), KHÔNG đăng xuất — chỉ thông báo tại chỗ.

8. **NEVER phục vụ đề `is_disabled = true` cho một lượt luyện tập MỚI hoặc tab Đáp án/transcript.**
   `is_disabled` là cổng DUY NHẤT ẩn đề khỏi luyện tập mới (`practice-hub`, `student-home`, `practice-exam` — kể cả `?action=wrong`, `practice-study` — MỌI action kể cả `reset`, `dictation-start`, `dictation-submit`,
   `dictation-segments`, `practice_start_attempt`). Lượt ĐÃ NỘP xem lại KHÔNG đi qua cổng này (§8) — đừng "sửa cho nhất quán" thành
   chặn luôn xem lại, đó là hai thứ khác nhau.

9. **NEVER tính điểm bằng `số câu đúng × 5`.**
   TOEIC dùng bảng quy đổi phi tuyến. Tra bảng `score_conversion`.

10. **NEVER phí thời gian vào disable right-click / chặn DevTools / chống screenshot.**
    Vô dụng, và làm phiền học sinh thật.

11. **NEVER coi "có tài khoản Auth" là "có quyền", và NEVER đọc role từ body, JWT hay `user_metadata`.**
    `user_metadata` người dùng tự sửa được. Role CHỈ ở `profiles.role`, chỉ `service_role` ghi, đọc từ DB mỗi
    request. Mọi Edge Function quản lý gọi `requireRole()` (`_shared/require-role.ts`) TRƯỚC khi đọc body hay chạm DB; mọi
    policy RLS cho `authenticated` đi qua `is_admin()`/`app_role()` (trừ việc đọc hàng `profiles` của chính mình). Không có hàng `profiles`, hoặc
    `is_disabled = true` → không có quyền gì. Mọi RPC cho `authenticated` cũng kiểm role ở trong hàm: `can_view_student()`,
    `can_manage_class()`, `is_admin()` hoặc `app_role()`, NEVER chỉ so `created_by`. Guard ở `/admin`, `/classes`, `/students` chỉ để hiển thị, không phải lớp bảo mật.
    Không action nào tạo, hạ hay vô hiệu một admin (thêm admin = SQL trong `docs/deployment.md`). `is_disabled` chặn ở request kế tiếp.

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
`question_groups_audio_listening_only`): vị trí audio quyết định timeline bài nghe (§6).

- Listening (Part 1–4): 100 câu — sách gốc 45 phút. Reading (Part 5–7): 100 câu — sách gốc 75 phút. Hai cột
  `exams.duration_listening`/`duration_reading` GIỮ trong schema (import/fixture còn ghi) nhưng KHÔNG còn quyết
  định deadline làm bài — xem "Luyện tập — thời lượng" bên dưới.
- Điểm: mỗi section 5–495, tổng 10–990 — vẫn tra `score_conversion`, không đổi bởi pivot này (NEVER #9, §2).

**Part 1 và Part 2 hầu như không có text trên giấy** — nội dung nằm trong audio. Part 1 chỉ có ảnh, Part 2 chỉ có dòng "Mark your answer...".

### Luyện tập — thời lượng

- **Làm cả đề ("Làm full test"): đếm ngược CỨNG `FULL_TEST_SECONDS = 7200` (120 phút), không cho chọn.** Hết
  giờ tự nộp, không hỏi. Mốc là `started_at` của lượt, client nhận `elapsedSeconds` (đồng hồ SERVER) từ
  `practice-start` — F5 giữa bài KHÔNG được thêm 120 phút mới. Đồng hồ chạy LIÊN TỤC qua cả Nghe lẫn Đọc — Nghe tiêu bao nhiêu thì Đọc nhận phần còn
  lại, KHÔNG phải hai deadline 45'/75' tách rời như chế độ thi cũ.
- **Luyện theo Part:** preset "Không giới hạn" / 15 / 30 / 45 / 60 phút (mặc định Không giới hạn, học viên tự
  chọn). Part có Nghe (1–4) luôn chạy hết theo độ dài audio của part đó, bất kể preset đã chọn.
- Thời gian làm bài hiển thị (không phải deadline) do CLIENT báo lúc nộp, server chỉ KẸP để chống số liệu rác —
  lý do đầy đủ ở §7 (khác hẳn timer server-side bắt buộc của chế độ thi cũ, đã xoá).

---

## 4. Schema

```
exams
  id, title, created_by
  is_disabled boolean not null default false   -- MỘT cờ duy nhất, thay is_published + practice_enabled cũ.
                                                -- default false: đề mới tạo xong là học viên thấy NGAY, không
                                                -- cần GV "xuất bản" hay "mở luyện tập" riêng. Trừ khi tick ẩn lúc nhập (§5).
  duration_listening (2700), duration_reading (4500)   -- GIỮ cột (import/fixture còn ghi), KHÔNG còn đọc để
                                                        -- tính deadline — xem §3.

tags                        -- gán nhãn đề để lọc trong hub
  id, name                  -- unique theo lower(name); seed TOEIC, ETS 2020..2026
exam_tags                   -- N-N, PK (exam_id, tag_id)
  exam_id, tag_id           -- GV gán trong trang sửa đề (combobox: gõ tên có sẵn = gán, tên mới = tạo rồi gán)

question_groups          -- MỌI part đều đi qua bảng này, kể cả group 1 câu
  id, exam_id, part (1-7), order_index
  audio_url, audio_duration_seconds  -- MỘT FILE MỖI GROUP Listening (§6). NULL với Part 5-7
  image_url              -- nullable
  passages JSONB         -- array, đủ cho Part 7 double/triple passage
  transcript             -- nullable, LỘ TỰ DO cho học viên đã định danh khi đề `is_disabled = false` (§8) —
                          --   không còn "chỉ lộ sau khi GV mở review" của chế độ thi cũ (bỏ hẳn)
  dictation_template     -- text, nullable; GV đánh dấu từ đục bằng `[từ]`. CHECK chỉ Part 1-4. Group chưa
                          --   đánh dấu → tự đục CỐ ĐỊNH, seed = FNV-1a(group.id) (không random mỗi lần mở)
                          --   Tự đục CHỈ chọn từ viết thường, không phải hư từ (đại từ/sở hữu, giới từ, trợ
                          --   động từ… — `dictation-function-words.ts`), ưu tiên từ không đuôi `-ly`. Trang sửa
                          --   đề HIỆN SẴN đúng bản tự đục đó trong ô mẫu (cùng `resolveMarkedText`) — GV chỉ sửa
                          --   dấu `[ ]`, không sửa thì cột vẫn NULL

questions
  id, group_id, question_no (1-200)
  question_text
  option_a, option_b, option_c, option_d   -- option_d NULL với Part 2
  correct_answer, explanation              -- LỘ TỰ DO cho học viên đã định danh (A3) — vẫn cấm đọc thẳng bảng
                                            --   này (NEVER #2, §2); cơ chế lộ có kiểm soát ở §8

profiles                                   -- role của tài khoản Auth (NEVER #11)
  user_id PK → auth.users (cascade)
  role: admin | teacher | student          -- tài khoản có từ trước migration 20261225090000 = admin
  is_disabled boolean not null default false
                                            -- RLS: đọc hàng của mình, admin đọc tất cả; KHÔNG grant ghi cho
                                            --   authenticated. SQL kiểm bằng app_role() / is_admin()

classes                                    -- mỗi lớp một giáo viên, mỗi học viên tối đa một lớp
  id, name, teacher_id → auth.users (restrict)  -- unique (teacher_id, lower(btrim(name))); client KHÔNG ghi được teacher_id
  ended_at timestamptz                       -- NULL = đang dạy; chỉ RPC class_set_ended(class, bool) ghi. Đã kết thúc → không giao
                                            --   bài mới (`class_ended`), học viên vẫn học và nộp bài đang có, KHÔNG khoá gì
  starts_on, ends_on date                    -- NULL được, ends_on >= starts_on; chỉ RPC class_set_dates(class, starts, ends) ghi; lớp có lịch học thì chỉ các RPC class_schedule_*, class_session_* ghi. ends_on là ngày
                                            --   DỰ KIẾN, tới ngày đó lớp KHÔNG tự kết thúc. Client giữ chuỗi YYYY-MM-DD, không qua Date
                                            -- RLS: admin, hoặc role teacher + teacher_id = mình. Còn học viên → không xoá được
  planned_sessions smallint                  -- số buổi dự kiến 1–200, NULL = lớp chưa đặt lịch học; chỉ RPC class_schedule_* và class_session_add ghi. Có lịch thì
                                            --   ends_on tính từ buổi cuối và class_set_dates báo `class_has_schedule`
  tuition_fee integer                        -- học phí của lớp (đồng), NULL = chưa đặt (KHÁC 0 = miễn phí); chỉ RPC class_tuition_fee_set ghi

class_tuition_overrides                    -- mức học phí riêng của một em trong một lớp; unique (class_id, student_id), bắt buộc có lý do. RLS deny-all
                                              --   Cặp này KHÔNG làm khoá chính: PostgREST sẽ coi bảng là bảng nối và mọi `students(count)` của lớp đều lỗi
tuition_entries                            -- sổ thu học phí: payment | refund, mỗi lần một dòng; RLS deny-all, client chỉ gọi RPC *tuition*. Học viên KHÔNG thấy
                                              --   Dòng đã ghi KHÔNG sửa, không xoá: sai thì huỷ kèm lý do rồi ghi lại. request_id unique nên gửi lại không ghi hai lần
  class_id (restrict), student_id (không FK) --   Lớp đã có khoản đóng thì không xoá được. Xoá học viên vẫn giữ tiền đã thu, tên lấy từ student_name
                                              --   KHÔNG lưu số nợ: tính lại mỗi lần đọc, công thức CHỈ ở tuition_student_rows() (nội bộ), web không tự tính.
                                              --   Mọi lớp: Phải thu + Đóng thừa + Đã thu từ em đã rời lớp = Đã thu + Còn nợ. Em đã rời lớp không còn nợ
                                              --   NEVER đưa học phí vào báo cáo học tập, thông báo, log, localStorage hay payload học viên

class_schedule_slots                       -- lịch cố định của lớp: PK (class_id, weekday), weekday 1 = thứ Hai … 7 = Chủ nhật; starts_at (giờ VN),
                                            --   duration_minutes. Mỗi thứ tối đa một buổi. RLS deny-all, client chỉ gọi RPC class_schedule*, class_session_*
class_sessions                             -- từng buổi học, sinh sẵn từ lịch; RLS deny-all. CHỈ để theo dõi, không liên quan bài giao; học viên không thấy
                                            --   Lịch chung ở trang Lớp học: class_sessions_calendar(from, to), chỉ buổi của lớp mình quản lý, tối đa 62 ngày
  id, class_id (cascade), source: schedule | added, status: scheduled | cancelled
  original_starts_at, starts_at, duration_minutes -- dời buổi chỉ đổi starts_at, original_starts_at giữ nguyên
  change_reason, change_note, changed_by, changed_at -- lý do dời/huỷ: mã cố định, `other` thì phải có ghi chú. Chữ thuần
  marked_at, marked_by                       -- lúc điểm danh gần nhất; chỉ class_attendance_save/_clear ghi. Buổi đã điểm danh thì không dời, huỷ hay xoá lịch được
                                              --   Đếm buổi: dời vẫn là một buổi; huỷ thì thêm một buổi bù ở cuối; thêm buổi thì bỏ buổi tương lai cuối
                                              --   cùng còn nguyên, không còn buổi để bỏ thì planned_sessions tăng 1. Đổi lịch hay số buổi chỉ thay buổi
                                              --   tương lai còn nguyên. Ngày kết thúc do SQL tính, dùng chung cho xem trước và lưu; web không tự tính

class_attendance                           -- điểm danh từng em mỗi buổi; RLS deny-all, học viên không thấy trong app
  PK (session_id, student_id)                -- session_id restrict: lớp đã có điểm danh thì không xoá được. Em chuyển lớp vẫn còn trong buổi cũ
  is_present, absence_reason, absence_note   -- nghỉ thì phải có lý do: mã cố định, `other` thì phải có ghi chú (≤ 300 ký tự, chữ thuần). Không có hàng = không tính em đó
                                              --   Client gọi class_attendance(session), class_attendance_save(session, entries, expected_marked_at) (thay cả buổi, lệch
                                              --   mốc → `attendance_changed`), class_attendance_clear(...). Điểm danh được từ giờ bắt đầu, sửa được cả khi lớp đã kết thúc
                                              --   attendance_due() chỉ role teacher, chỉ lớp mình dạy: buổi đang diễn ra hoặc sắp bắt đầu, nguồn của popup nhắc điểm danh.
                                              --   "Chưa điểm danh" bỏ qua buổi được sinh cho ngày đã qua. NEVER đưa lý do nghỉ vào log, localStorage hay payload học viên

students                                   -- hồ sơ học viên; admin cấp, học sinh không tự đăng ký
  id, full_name, student_code   -- full_name chỉ để hiển thị
  class_id → classes (restrict)              -- NULL = chưa xếp lớp, chỉ admin thấy; hàng của GV/admin luôn NULL
  user_id UNIQUE → auth.users (set null)     -- tài khoản của học viên; NULL = chưa cấp. GV/admin cũng có một hàng
                                            --   (user_id = chính họ) để tự làm bài, KHÔNG hiện trong danh sách học viên
  entry_total, entry_listening, entry_reading -- điểm đầu vào GV/admin nhập, NULL = chưa có; học viên KHÔNG thấy trong app (chỉ có trong báo cáo in), NEVER đưa vào log hay
                                            --   payload học viên. Nghe và Đọc có cả hai hoặc bỏ trống cả hai, có thì cộng đúng bằng tổng; chỉ RPC
                                            --   student_entry_score_set(student, total, listening, reading) ghi, cả ba NULL = xoá
  created_by, created_at                     -- created_by chỉ là dấu vết "ai tạo", KHÔNG phải quyền xem
                                            -- client chỉ SELECT; mọi ghi đi qua function `manage-users` (trừ điểm đầu vào, qua RPC trên). Action `remove-from-class` chỉ đưa
                                            --   class_id về NULL (giữ tài khoản, lịch sử), sau đó chỉ admin xếp lớp lại được. Trang Người dùng
                                            --   (chỉ admin, người khác nhận rỗng): RPC admin_people_list(...), admin_people_counts(); Tổng quan (chỉ admin,
                                            --   người khác lỗi 42501): admin_overview(), admin_learning_activity(class, 7|30) = số việc đã xong
                                            --   mỗi ngày giờ VN + 20 bài nộp mới nhất, bỏ lượt GV/admin; tên GV của lớp (chỉ admin):
                                            --   admin_list_users(query, role, limit, offset); tiến độ một lớp: class_progress(class),
                                            --   tab Tổng quan của lớp: class_overview(class). "Có học trong 7 ngày" có MỘT định nghĩa
                                            --   (students_last_activity, nội bộ): Thi thử kể cả chưa nộp, Luyện tập, nghe điền từ, ôn từ
                                            --   Chi tiết một học viên (admin hoặc giáo viên của lớp, người khác lỗi 42501): student_profile_header,
                                            --   student_overview (điểm, % đúng, theo Part: chỉ lượt Thi thử đã nộp), student_question_labels (nhãn câu
                                            --   hay sai, chỉ câu đã trả lời), student_assignment_list (bài giao của lớp hiện tại, kể cả đề/sổ đang ẩn),
                                            --   student_vocab_overview (chỉ số đếm, KHÔNG trả chữ hay nghĩa của thẻ), student_activity_calendar (số việc
                                            --   mỗi ngày trong 84 ngày + chuỗi ngày, không có kết quả), student_notes_list
                                            --   admin_list_students(), admin_people_page() còn trong DB nhưng app không gọi nữa
                                            --   Thống kê (admin + giáo viên): class_list_stats() = 7 ngày qua và số việc cần xử lý của từng lớp, mọi đề;
                                            --   practice_stats_overview, practice_wrong_rate, practice_question_choices chỉ đếm
                                            --   lượt Thi thử đã nộp, admin chỉ thấy đề mình tạo. Cả bốn bỏ lượt GV/admin
                                            --   Tab Phân tích học tập của lớp thêm: class_score_trend(class, week|month, since) = điểm TB full test
                                            --   mỗi mốc giờ VN, mỗi em góp MỘT điểm mỗi mốc; class_part_matrix, class_student_part,
                                            --   class_question_wrong_students. Tham số p_mode (all|first|latest, mặc định all) chọn câu trả lời theo
                                            --   từng em × từng câu trong khoảng thời gian (class_stat_answers, nội bộ), KHÔNG theo lượt; số lượt nộp
                                            --   và xu hướng điểm không theo mode. Tỷ lệ ở đây chỉ chia cho câu ĐÃ TRẢ LỜI

score_conversion
  section, raw_correct, scaled             -- seed một lần, KHÔNG đổi bởi pivot này (§3)

practice_attempts
  id, exam_id (restrict), student_id (cascade)
  scope: full | part
  parts integer[]                          -- các Part đã chọn (1-7, sắp + bỏ trùng) nếu scope='part', NULL nếu 'full'
  self_timer_seconds                       -- full: LUÔN 7200, học viên KHÔNG chọn được. part: học viên tự
                                            --   chọn preset Không giới hạn/15/30/45/60 phút.
  started_at                               -- mốc mở lượt LẦN ĐẦU — BẤT BIẾN, không reset khi mở lại lượt dở
                                            --   (trước đó mỗi lần resume từng ghi đè giá trị này). Ngoại lệ:
                                            --   lượt full DỞ đã quá 7200s bị `practice_start_attempt` XOÁ, mở lại
                                            --   = lượt MỚI (lượt dở không có đáp án nào được lưu nên không mất gì)
  submitted_at
  duration_seconds                         -- học viên BÁO (client đo lúc mount → lúc nộp), server KẸP
                                            --   [0, min(now() − started_at, trần)] — CHỈ để hiển thị/thống kê,
                                            --   KHÔNG quyết định điểm (lý do đầy đủ ở §7)
  raw_correct, raw_total
  scaled_listening, scaled_reading, total_score  -- CHỈ khi scope='full' (CHECK)
  -- unique (student_id, exam_id, scope, coalesce(parts,'{}')) WHERE submitted_at IS NULL
  --   → một lượt ĐANG DỞ cho mỗi (em, đề, scope, parts); nộp rồi thì bắt đầu lại = HÀNG MỚI (làm lại VÔ HẠN)

practice_answers
  PK (attempt_id, question_id)
  selected
  is_correct  NOT NULL                     -- không có clamp theo deadline nên mọi câu trong đúng phạm vi
                                            --   (scope/part) đều chấm ngay lúc nộp — không có trạng thái "chưa chấm"

dictation_attempts                         -- BẢNG RIÊNG, KHÔNG phải một `scope='dictation'` trong practice_attempts
                                            --   (cùng nguyên tắc "vòng đời khác thì bảng khác" bên dưới)
  id, student_id (cascade), exam_id (restrict), group_id (cascade)
  blank_source: teacher | auto              -- GV đã đánh dấu [từ] hay tự đục
  marked_text                                -- SNAPSHOT văn bản đã đánh dấu LÚC LÀM — GV sửa dictation_template
                                              --   sau đó KHÔNG làm sai lịch sử (xem lại dựng từ snapshot)
  answers JSONB, blanks_total, correct_count
  duration_seconds                           -- cùng nguyên tắc practice_attempts.duration_seconds
  submitted_at                               -- KHÔNG có hàng "đang dở": chỉ INSERT lúc nộp (không cần resume)

vocab_decks                                -- bộ từ học viên tự đặt tên; deny-all, chỉ function `vocab` (service_role)
  id, student_id (cascade), name            -- unique (student_id, lower(btrim(name))); trigger trần 50 bộ/em
  unique (id, student_id)                    -- đích của FK kép bên dưới

vocab_cards                                -- sổ từ: một từ = MỘT thẻ = MỘT lịch FSRS, trên MỌI bộ
  id, student_id (cascade), word             -- unique (student_id, lower(btrim(word))); trigger trần 1000 thẻ/em
  deck_id                                    -- NULL = "Chưa phân loại". FK KÉP (deck_id, student_id) →
                                              --   vocab_decks(id, student_id) ON DELETE SET NULL (deck_id): bộ cùng
                                              --   chủ với thẻ do DB bảo đảm; xoá bộ → thẻ về Chưa phân loại, GIỮ lịch ôn
  meaning, context_sentence                  -- context_sentence = SNAPSHOT client chép từ màn xem lại (≤ 300).
                                              --   Function `vocab` KHÔNG BAO GIỜ đọc questions/question_groups
  source_kind: practice | dictation | manual | book
                                              --   book = từ học từ sổ dùng chung: chỉ đọc, không xuất, KHÔNG tính vào
                                              --   trần 1000; chỉ sinh khi chấm lần đầu hoặc xếp vào bộ riêng
  exam_id, group_id, question_id             -- ON DELETE SET NULL: đề/câu bị xoá thì thẻ vẫn còn, mất link nguồn
  due_at, stability, difficulty, state, reps, lapses, … -- cột FSRS-6 (ts-fsrs), chỉ server tính: action `review`
                                              --   chỉ nhận rating + reps client đã thấy, `now` LUÔN là đồng hồ
                                              --   server; update kèm `.eq('reps', …)` → 409 `review_conflict`
                                              --   (bấm đúp/gửi lại không chấm 2 lần). ts-fsrs KHÔNG vào bundle HS
  -- RPC vocab_deck_summary(student) → số thẻ + số đến hạn theo từng bộ

vocab_books                                -- sổ từ DÙNG CHUNG do admin nhập Excel (function `vocab-books`); deny-all
  id, name, is_hidden, word_count, created_by -- unique lower(btrim(name)): nhập lại cùng tên = cập nhật, giữ tiến độ.
                                              --   Ẩn hay xoá sổ KHÔNG đụng thẻ học viên đã có
vocab_book_words                           -- từ trong sổ; "đã học" = thẻ CÙNG CHỮ có reps > 0, nên tính chung mọi sổ
  id, book_id (cascade), position, word, meaning, level, pos, ipa_*, example*, tip, part, …
  edited_at                                   -- admin sửa tay một từ trên web (không đổi được `word`); nhập lại Excel ghi đè
                                              --   và xoá dấu này, bản xem trước báo số từ sẽ bị ghi đè

study_sessions                             -- PHIÊN "Luyện tập" (không thi): một phiên = (đề, parts) học viên đang luyện
  id, student_id (cascade), exam_id (restrict)  -- delete-exam chặn 409 `has_study_sessions` như lượt luyện tập
  parts integer[], total_count, done_count, correct_count  -- SNAPSHOT lúc mở/lúc kiểm; Làm lại từ đầu → ĐÓNG phiên cũ
  created_at, last_activity_at, closed_at   --   (giữ snapshot cho lịch sử), Bắt đầu sau đó = phiên MỚI
study_answers                              -- PK (student_id, question_id): đáp án Luyện tập mới nhất của MỘT câu, ghi
  selected, is_correct, answered_at         --   lúc "Kiểm tra" nhóm. "Câu còn lại" = câu CHƯA có hàng ở đây
study_checks                               -- mỗi lần Kiểm tra một nhóm: question_count, correct_count, seconds
  id, student_id, session_id, exam_id, group_id, part, checked_at  -- seconds = client đo, server KẸP [0, 900], chỉ hiển thị
vocab_review_events                        -- nhật ký ôn từ (1 hàng/lần chấm; backfill 1 hàng/thẻ) — nguồn chuỗi ngày/
  id, student_id, card_id, reviewed_at      --   mục tiêu ở trang chủ; deny-all, function `vocab` ghi (lỗi ghi chỉ log)
  rating                                     -- 1 Again … 4 Easy; NULL = lượt ôn từ trước khi có cột này, không đoán lại

assignments                                -- bài giao có hạn cho MỘT lớp; RLS deny-all, client chỉ gọi RPC assignment_*
  id, class_id (cascade), kind: exam | vocab_book
  exam_id | book_id (restrict)               -- xoá đề/sổ đang giao bị chặn 409 `has_assignments`, kèm tên lớp
  parts integer[], new_words                 -- đề: NULL = cả đề; sổ: số từ mới phải học
  due_at, assigned_by, created_at            -- chỉ sửa được hạn; đổi nội dung = xoá rồi giao lại
  due_set_at                                 -- lúc đặt hạn hiện tại; chỉ nhắc `due_soon` khi hạn được đặt trước hạn hơn 24 giờ
                                              --   KHÔNG lưu trạng thái: Xong / Trễ / Chưa làm tính lại mỗi lần đọc. Đề xong =
                                              --   MỘT lượt Thi thử nộp sau lúc giao phủ đủ Part (Luyện tập không tính);
                                              --   sổ xong = học N từ mới sau lúc giao, hoặc đã học hết sổ. Người phải làm =
                                              --   học viên ĐANG ở lớp. Đề/sổ ẩn → học viên không thấy bài giao
                                              --   class_unfinished() (nội bộ) tính cùng quy tắc theo tập cho số liệu lớp, notification_scan() tính lúc xong
                                              --   của bài sổ từ theo tập: sửa phải khớp assignment_outcome()
                                              --   Trang kết quả: assignment_detail(assignment), assignment_progress(assignment). Điểm lấy từ ĐÚNG lượt
                                              --   hoàn thành bài (assignment_attempt, nội bộ), không phải lượt cao nhất; bài theo Part chỉ đếm câu của
                                              --   Part được giao. assignment_create_many(classes[], ...) giao nhiều lớp, hỏng một lớp là không giao lớp nào
                                              --   student_assignments(student) chỉ service_role, function `student-home` gọi

notifications                              -- thông báo trong app (chuông ở đầu trang); RLS deny-all, client chỉ gọi RPC notification_*
  id, user_id (cascade), kind, assignment_id (cascade) -- học viên: assigned | due_changed | due_soon; giáo viên của lớp: submitted | closed
  due_mark, done_count, total_count          -- due_mark = hạn mà dòng nhắc nói tới; unique (user_id, assignment_id, kind, due_mark) nên
  read_at, created_at                         --   quét lại không tạo trùng; submitted gộp MỘT dòng mỗi bài, cập nhật thì thành chưa đọc
                                              --   KHÔNG sao chép tên đề, tên lớp, hạn: đọc lúc xem. visible_notifications() (nội bộ) là quy tắc
                                              --   DUY NHẤT cho "ai còn thấy dòng này" (còn ở lớp, còn dạy lớp, đề/sổ không ẩn, due_soon chỉ khi chưa xong); danh sách và số
                                              --   chưa đọc đều dùng nó. assigned/due_changed ghi trong assignment_create/assignment_set_due;
                                              --   ba loại còn lại do notification_scan() ghi, pg_cron gọi mỗi 5 phút, không role client nào gọi
                                              --   được. Dòng quá 60 ngày tự xoá

student_goals                              -- mục tiêu tổng điểm GV/admin đặt cho một học viên; RLS deny-all, học viên KHÔNG thấy trong app, chỉ có
                                              --   trong báo cáo giáo viên in ra gửi
  student_id PK (cascade), target_total      -- 10–990, chia hết cho 5; ghi qua RPC student_goal_set(student, target), NULL = bỏ mục tiêu
  set_by (set null), updated_at              -- đọc qua class_progress và student_profile_header

learning_reports                           -- báo cáo học tập của một học viên trong một lớp; deny-all kể cả service_role, client chỉ gọi RPC
  id, student_id (cascade), class_id, …      --   learning_report_*. Mỗi em mỗi lớp tối đa MỘT bản nháp; chốt thì được số phiên bản tăng dần
                                              --   Nháp: số liệu tính lại mỗi lần mở (learning_report_data, nội bộ, không role client nào gọi được).
                                              --   Em đã chuyển lớp thì nháp của lớp cũ chỉ xem và xoá được, không lưu hay chốt (`report_class_changed`)
                                              --   Chốt: chép số liệu vào snapshot, từ đó KHÔNG sửa hay xoá được; muốn sửa thì tạo bản mới từ bản cũ (cùng lớp)
                                              --   Mục "Thời gian học tập" (khoá `attendance`): số buổi có mặt, nghỉ và lý do nghỉ của em trong kỳ, CÓ in ra; lớp không có buổi
                                              --   nào trong kỳ thì null và ẩn mục. Bản chốt cũ không có khoá này, phải luôn đọc được
                                              --   Nhận xét là chữ thuần. NEVER đưa student_notes, nội dung câu hỏi, đáp án hay từ vựng vào báo cáo
                                              --   Bản PDF do trình duyệt in, KHÔNG lưu file nào. Học viên không mở được báo cáo trong app

teacher_question_notes                     -- sổ ghi chú RIÊNG của GV/admin ở màn Luyện tập (công cụ giáo viên)
  PK (user_id, question_id)                 -- mỗi người một ghi chú mỗi câu; xoá hết chữ = xoá hàng
  exam_id, part, question_no                -- trigger điền từ `questions`, giá trị client gửi bị bỏ qua
  content JSONB, updated_at                 -- JSON của Tiptap, ≤ 20000 byte (CHECK); không bao giờ lưu/dựng HTML thô

student_notes                              -- ghi chú của GV/admin VỀ một học viên, ở tab Hồ sơ; học viên KHÔNG BAO GIỜ thấy
  id, student_id (cascade), author_id (set null) -- đọc: can_view_student(); sửa/xoá: thêm điều kiện là người viết
  content, created_at, updated_at            -- chữ thuần 1–2000 ký tự; author_id và updated_at client không ghi được.
                                              --   Em chuyển lớp thì người đọc đổi theo lớp mới. NEVER đưa vào log hay payload học viên
```

**Lý do mọi part đều dùng `question_groups`:** để code render không phải if-else theo từng part. Part 5 chỉ là group có 1 câu.

**Lý do `audio_url` nằm trên `question_groups`:** một file mỗi group Listening (§6). Part 1/2 mỗi group đúng 1 câu nên đó cũng là một-file-một-câu; Part 3/4 mỗi group 3 câu nên là một-file-một-đoạn-hội-thoại. Group là ĐỘ MỊN ĐÚNG — không có gì lặp, nên không có gì để không nhất quán. `audio_duration_seconds` bắt buộc khi có `audio_url` (CHECK ở DB).

**Lý do `correct_answer`/`explanation`/`transcript` không còn cột/cờ nào "khoá" riêng:** trước pivot, các cột
này bị NEVER "không trả đáp án lúc đang thi" cũ chặn tuyệt đối trong lúc thi, rồi mở dần theo
`review_unlocked_at` per-attempt. Không còn "đang thi" để mà bảo vệ công bằng giữa các thí sinh — luyện tập
không đồng bộ, mỗi em một lượt độc lập, không ai đang "thi cùng" để so sánh. Rủi ro còn lại thuần là bản quyền
nội dung sách in (§12), chặn bằng tài khoản được cấp + noindex (§2 NEVER #5/#6), không phải bằng che giấu dữ liệu.

**Lý do client ghi THẲNG `teacher_question_notes` và `student_notes` (không qua Edge Function):** đây là chữ của chính người viết, không chứa nội
dung đề, nên RLS (`user_id = auth.uid()` + `app_role()` là admin/teacher; với `student_notes` là `can_view_student()` + `author_id`) là đủ. Client vẫn không đọc `questions` (NEVER #2):
vị trí câu do trigger điền. Tiptap chỉ nằm trong chunk nạp động (`verify:student-bundle` chặn). Sổ ghi chú câu hỏi dùng React state, không
TanStack Query, vì nằm trong khung học viên (§7).

**Lý do Luyện tập có bảng RIÊNG (`study_*`), không phải `scope='study'` của `practice_attempts`:** `practice_attempts`
mang nghĩa "một lượt có điểm" (Thi thử: `scaled_*`/`total_score`, đồng hồ, nộp một lần). Luyện tập lưu từng nhóm ngay
lúc kiểm, không nộp, không đồng hồ, làm đi làm lại. Trộn chung là mọi truy vấn điểm phải nhớ lọc — thiếu một chỗ
thì Luyện tập lọt vào "Điểm cao nhất", H3 % theo Part hay trang GV. **Luyện tập KHÔNG vào điểm, H3, "Điểm cao nhất"**
— kết quả chỉ hiện ở hub/`/history`/trang chủ của chính học viên. Trang GV/admin chỉ đếm số việc và lúc hoạt động, không hiện kết quả.

**Lý do `dictation_attempts` là bảng RIÊNG, không phải một giá trị `scope` trong `practice_attempts`:** vòng
đời khác hẳn — dictation không có khái niệm "đang dở" (chỉ INSERT lúc nộp), practice thì resume được và có
`self_timer_seconds`/`duration_seconds` mang ý nghĩa khác. Một cột phân loại dùng chung nghĩa là if-else rải
rác ở nhiều chỗ, mỗi chỗ là một cơ hội để logic của luồng này rò sang luồng kia.

**`practice_answers.is_correct` là `NOT NULL`** vì không có clamp theo deadline: mọi câu trong đúng phạm vi đều được chấm ngay lúc nộp, không có trạng thái trung gian nào cần `NULL` để mã hoá.

**`students` tách khỏi `auth.users`:** mọi dữ liệu luyện tập gắn `students.id`; `students.user_id` nối sang tài khoản. `resolveIdentity(admin, req)` đi từ JWT → `profiles` (còn bật) → hàng `students` của người đó. Xoá tài khoản thì `user_id` về NULL, lịch sử còn. Đổi email thì trigger `revoke_logins_on_email_change` trên `auth.users` gỡ liên kết Google và phiên cũ: Google nhận người theo mã riêng chứ không theo email hiện tại, không gỡ thì chủ email cũ vẫn vào được. Kế hoạch 3 role: `plans/261224-1908-phan-quyen-admin-teacher-student/plan.md`.

**Làm lại:** học viên tự bấm "Luyện lại" bất cứ lúc nào, không giới hạn số lần, không cần GV can thiệp — khác hẳn chế độ thi cũ (thi lại phải GV tạo link mới, đã xoá cùng toàn bộ `exam_links`).

**Mã lỗi runtime khi đề ẩn vẫn là `PRACTICE_CLOSED`** (giữ nguyên tên cũ dù cờ đổi tên thành `is_disabled`) — tránh sửa `_shared/practice-errors.ts` không cần thiết; đọc mã lỗi, đừng suy diễn từ tên cờ.

---

## 5. Pipeline nhập đề

```
PDF sách → AI extract từng trang → Excel (2 sheet) → validator → import → DB
                └── HOÃN ở v1 ──┘
```

**Phạm vi v1: nhập tay 1 đề vào Excel. Chỉ xây validator + importer, KHÔNG xây AI extract.**
Lý do: chứng minh toàn bộ luồng làm bài chạy được trước, rồi mới tự động hoá phần tốn công (~3–6h người/đề). Đừng xây tool cho một quy trình chưa biết đúng hay sai. Phần "Quy tắc extract" bên dưới là ghi chú cho v2.

**Hai đường nhập, cùng một parser + validator:**
- **Trang web** `/admin/exams/new` — tải file mẫu, chọn .xlsx + thư mục media, đối chiếu với hằng số §3, báo lỗi kèm số dòng Excel, rồi ghi. File Excel KHÔNG được lưu ở đâu cả; chỉ media lên bucket.
- **Dòng lệnh** `npm run import:exam` — vẫn là đường đi cho remote (`--remote`), và là đường duy nhất chạy `ffprobe`. Trang web đo độ dài audio bằng bộ giải mã của trình duyệt, cùng phép làm tròn LÊN.

Trang web KHÔNG phải form gõ 200 câu: Excel là công cụ soạn đề. Việc của trang đó là ba thứ Excel không làm được — đối chiếu hằng số, báo lỗi có số dòng, và đưa media lên bucket. Sửa nội dung thì sửa trong Excel rồi đọc lại.

**Cập nhật đề ĐÃ nhập từ Excel** (trang sửa đề → "Cập nhật từ Excel", `edit-exam?action=xlsx-preview|xlsx-apply`):
cùng mẫu, parser, validator (bỏ qua cột media). Cấu trúc phải TRÙNG KHÍT đề trong DB (câu theo `question_no`, nhóm theo
`(part, order)`), lệch là từ chối kèm số dòng. Server tự tính diff, cho xem trước, rồi ghi đè nội dung trong MỘT
transaction (`apply_exam_content_update`, chỉ `service_role`). Chặn cứng khi > 10% ô tiếng Anh khác, vì đó là file của
đề khác. KHÔNG ghi media hay `dictation_template`, KHÔNG chấm lại lượt cũ. Đây là đường nạp giải thích mới cho đề đã có
học viên — ĐỪNG xoá đề rồi nhập lại.

**Ẩn lúc nhập và "Cần kiểm tra":** trang nhập có ô "Ẩn đề sau khi nhập" (mặc định không tick, ghi `is_disabled` cùng
transaction nhập). "Cần kiểm tra" ở trang Đề thi và Tổng quan là số ĐẾM tính ra (câu thiếu giải thích, nhóm Part 1–4
thiếu transcript; RPC `admin_exam_review_status()`), không phải cờ mới — cờ duy nhất vẫn là `is_disabled`.

**Cấu trúc đề khoá cứng.** Sửa được mọi nội dung; KHÔNG thêm/xoá câu, không đổi `question_no`, `part` hay cách
chia group — hằng số §3 và FK sang `practice_answers`/`dictation_attempts` đều dựa vào đó — kể cả khi cập nhật từ Excel.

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

Cắt file CD thành **một file cho mỗi group**, không phải 4 file theo part và không phải 1 file dài cho cả bài:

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

**Vì sao không phải 4 file theo part:** với một dòng liền, app chỉ biết một con số offset — nó KHÔNG biết khi nào chuyển sang câu kế tiếp, nên phải hiện cả 100 câu và để học sinh tự dò theo băng. Một file mỗi group thì biên giữa các câu nằm trong DỮ LIỆU: hết file là hết nhóm câu đó.

### Phát — liền mạch, offset phía CLIENT

Học sinh bấm **Bắt đầu một lần duy nhất**. File của phạm vi đang luyện (mọi part Nghe nếu làm full test; đúng
part nếu luyện theo part) nối tiếp tự động qua `useSequentialAudio`, offset tính từ lúc CHÍNH TRÌNH DUYỆT bắt
đầu phát — không có đồng hồ server để neo vào (khác cơ chế `listening_started_at` của chế độ thi cũ, đã xoá).

- Nút "Bắt đầu" là user gesture bắt buộc để qua autoplay policy trình duyệt. Đừng để logic nào tự `play()`
  trước khi học sinh bấm.
- Chỉ hiện nhóm câu của đoạn ĐANG PHÁT — 1 câu ở Part 1/2, 3 câu ở Part 3/4. Hết đoạn thì tự sang nhóm kế tiếp.
- Preload đoạn kế tiếp trong lúc đang phát đoạn trước.
- Không có stall credit, không có resume-by-offset kiểu server: **F5/mất mạng giữa lượt = mất tiến độ nghe**,
  phải luyện lại từ đầu trên CÙNG lượt (chấp nhận được — lý do đầy đủ ở §7). Với full test, đồng hồ chung (§3)
  KHÔNG dừng khi mất tiến độ — thời gian đã trôi vẫn tính, chỉ audio/đáp án reset.
- Trang xem lại (tab Đáp án/transcript, `/history`, `/dictation/history`, trang GV) NGƯỢC LẠI: player chung
  (sóng âm thật bấm/kéo để tua, MỘT nút tốc độ bấm vòng 1/1.25/1.5/0.75 nhớ trên máy, phím Alt — lùi 3s là Alt+J), tua/nghe lại tự do — không phải đang làm bài nên
  không cần chặn. Màn làm bài giữ nguyên, không có các nút này.

### Presigned URL (S3)

- **GET: TTL 3 giờ** (đủ dư cho full test 120 phút + học viên vào muộn/mạng chậm). Function trả URL TUYỆT ĐỐI.
- **Ký media của PHẠM VI ĐÃ CHỌN một lần** (`signMediaPaths`, HMAC thuần — không gọi mạng) lúc `practice-start`
  (full = mọi part, part = chỉ part đó), giữ trong session state. Ký lại mỗi render → query string đổi → cache
  bust → tải lại từ đầu.
- **Upload của GV: presigned PUT, TTL 2 giờ, KÝ KÈM Content-Type** lấy theo allowlist đuôi file
  (`_shared/media-mime.ts`). Client gửi đúng `contentType` server trả, KHÔNG dùng `file.type` (vd `.m4a` lệch
  → 403).
- Key encode chặt RFC 3986 (`objectUrl` trong `_shared/media-s3-core.ts`): `encodeURIComponent` để nguyên
  `!'()*` → tên kiểu `anh (1).png` từng bị `403 SignatureDoesNotMatch`.

### Chi phí

- Lưu trữ: B2 miễn phí **10 GB**. ~21 MB audio/đề ở mono 64 kbps (+ ảnh vài MB) → chạm trần ở khoảng 350 đề.
  Nhập đề mới ở mono 64 kbps.
- Egress: B2 miễn phí tới **3 lần dung lượng đang lưu**/tháng, vượt thì $0,01/GB. Nhân theo SỐ LƯỢT LUYỆN TẬP
  thật sự phát sinh (học viên làm lại bao nhiêu lần tuỳ ý) — theo dõi Caps & Alerts. Giao dịch GET/HEAD/list
  miễn phí (trang giá B2, đọc 2026-12-15 — kiểm lại nếu Backblaze đổi giá).

Media ở **Backblaze B2** qua S3 API (`aws4fetch`, lõi chung `_shared/media-s3-core.ts` cho Edge Functions lẫn
script). Local dùng S3 protocol của Supabase local (bucket `exam-media`; `npm run media:local-env` ghi
`supabase/functions/.env`). Đổi nhà cung cấp = đổi env `MEDIA_S3_*`, không đụng code hay schema: DB chỉ lưu object
key `<examId>/<file>`, không lưu URL. R2 bị loại vì có thể bị đòi thẻ.

**Không dùng Google Drive:** không hỗ trợ Range request đàng hoàng (resume/seek sập), có quota chống lạm dụng, link không hết hạn, trả HTML interstitial thay vì bytes.

---

## 7. Trạng thái làm bài (client)

### Đáp án — React state thuần, KHÔNG bền qua reload (chủ ý)

Đáp án của một lượt luyện tập đang làm sống trong React state (`features/practice`), KHÔNG phải `localStorage`,
KHÔNG phải TanStack Query cache. **F5 / đóng tab / mất mạng giữa lượt → MẤT lượt đang dở**, phải bắt đầu lại
trên CÙNG hàng (`practice_start_attempt` upsert theo `(student_id, exam_id, scope, parts)`). Chấp nhận được: đây
là tự luyện tập tự nguyện, không deadline nộp bài chung, không áp lực "thi thật" — làm lại tốn vài phút, không
phải mất trắng một buổi thi 2 tiếng như chế độ cũ (bộ máy `localStorage` + đồng bộ server liên tục của chế độ
cũ tồn tại chính vì cái giá của việc mất bài ở đó cao hơn nhiều).

Phiên đăng nhập VẪN bền qua reload (supabase-js giữ và tự làm mới), tách biệt với đáp án của một lượt. `callFunction`
lấy token mới bằng `getSession()` ở MỖI lần gọi, nên token hết hạn giữa bài 120 phút không làm mất bài. Mất mạng đúng lúc
làm mới token → `SessionUnavailableError`, đáp án còn nguyên, nộp lại được; đừng biến lỗi đó thành đăng xuất.

### Route lồng nhau — mỗi bước một URL, rời trang làm bài luôn qua xác nhận

`/practice/:examId/study?parts=` (Luyện tập) và `/practice/:examId/wrong` (Câu sai) là route con của layout đã
gate, KHÔNG chặn rời trang: đáp án lưu theo từng nhóm lúc Kiểm tra, nên F5/Back chỉ mất nhóm đang dở, không mất phiên
(có breadcrumb). Ngoại lệ: giáo viên còn ghi chú CHƯA LƯU ĐƯỢC trong sổ thì rời trang phải xác nhận. Mất phiên ở `study`
thì màn hình vẫn giữ dưới form đăng nhập, như `do`. Ngược lại `do` (Thi thử) vẫn qua modal xác nhận ở dưới.

`/practice/:examId` và `/dictation/:examId` là LAYOUT ROUTE: mỗi bước có URL riêng (`index`/`setup`/`do`/`result`
bên luyện tập; `index`/`:groupId`/`:groupId/result` bên dictation), không còn máy trạng thái giữ tại chỗ. F5 ở
`do` gọi LẠI `practice-start` trên CÙNG hàng lượt đang dở — full test giữ đồng hồ SERVER (`started_at`, không về
120'); luyện theo part có đặt giờ thì đếm lại từ đầu (đồng hồ đó là của client). F5 ở `:groupId` chỉ tải lại
đoạn (dictation không có hàng "đang dở"). Trang làm bài KHÔNG có breadcrumb (`student-breadcrumbs.ts`:
`crumbs: []`) và, KHI ĐÃ VÀO BÀI, rời bằng BẤT KỲ cách nào trong app (Back, sidebar, gõ URL khác) đều qua modal
xác nhận (`useBlocker` + `useLeaveAttemptGuard`); đóng tab/F5/gõ URL mới ngoài app thay vào đó là hộp thoại
NATIVE của trình duyệt (`beforeunload`). `do` đang `starting`/lỗi `practice-start` thì KHÔNG chặn
(`useLeaveAttemptGuard(enabled)`) — chưa có bài nào để mất, và màn lỗi không-thử-lại-được không được thành ngõ
cụt. Kết quả vừa nộp đi qua `location.state`: F5/Back/Forward HIỆN LẠI (react-router giữ state trong
`history.state`, signed URL media hết hạn sau 3 giờ), bookmark/tab mới thì về trang đề. App dùng data router
(`createBrowserRouter([{ path: '*', element: <AppRoot/> }])` bọc `<Routes>` con cháu giữ NGUYÊN) CHỈ để có
`useBlocker` — không đổi gì khác về cấu trúc route.

### TanStack Query — CHỈ trong phần quản lý

- **KHÔNG dùng TanStack Query cho state làm bài của học sinh.** Đáp án đang làm là state phiên làm việc thuần
  (transient session state), không phải dữ liệu cache đồng bộ từ server — đúng thứ TanStack Query sinh ra để
  quản lý là một phạm trù khác. Đưa nó vào đây là lệch phạm trù.
- Rào bằng cấu trúc, không rào bằng kỷ luật: `/admin/*`, `/classes/*`, `/students/*` dùng CHUNG một chunk lazy (`staff-app.tsx`) và một
  `QueryClient` cho mỗi tài khoản; `QueryClientProvider` chỉ nằm ở đó → mọi route
  học sinh (`/`, `/practice*`, `/dictation*`, `/history*`, `/vocab*`) **không chạm được** TanStack Query, không ai ở phiên
  sau "cải thiện" một hook học sinh thành `useQuery`/`useMutation` được.
- **Chuông thông báo (`features/notifications`) nằm trong khung chung của cả ba role nên dùng React state**, không TanStack Query,
  không import `features/teacher`. Đổi tài khoản là dựng lại từ đầu (`key` theo user id).
- **Popup điểm danh (`features/attendance`) cũng nằm trong khung chung**: React state, nạp động và chỉ cho role teacher. Popup chờ khi đang ở màn làm
  bài, đang gõ hoặc đang mở hộp thoại khác; "Để sau" nhắc lại sau 10 phút (localStorage chỉ giữ id buổi và mốc giờ).
- Guard: `verify:student-bundle` — điểm neo `routes/practice-shell.tsx` (đổi từ `routes/take-exam.tsx` cũ khi
  chế độ thi bị xoá).

---

## 8. Xem đáp án và transcript — tự do cho học viên đã định danh (A3)

Khác hẳn chế độ thi cũ: KHÔNG còn khái niệm "nộp xong mới thấy điểm" / "GV mở review mới lộ đáp án". Một học
viên đã đăng nhập (`resolveIdentity` qua) xem được đáp án đúng, giải thích, và transcript của một đề **BẤT CỨ
LÚC NÀO** — kể cả trước khi làm bài — miễn đề đó `is_disabled = false`. Đây không phải một khe hở: là quyết
định SẢN PHẨM có chủ đích (mã A3) — luyện tập không phải thi, không có "công bằng giữa các thí sinh" nào để bảo vệ.

Năm cổng đọc `correct_answer`/`explanation`/`transcript`:

1. **Tab "Đáp án/transcript" trên trang đề** (`/practice/:examId`) — Edge Function `practice-exam?action=answers`.
   Gate: `resolveIdentity` + `is_disabled = false`. KHÔNG gọi `assertNoSecretsInPayload` — payload CHỨA
   đáp án CHỦ ĐÍCH, gọi hàm đó vào sẽ tự làm sập chính response cần trả (comment một dòng ngay chỗ đó trong
   `supabase/functions/practice-exam/answers-action.ts` nhắc lại điều này).
2. **`edit-exam?action=read`** (admin sửa đề) — không đổi bản chất, chỉ bỏ cổng khoá "đề đang mở không sửa được"
   của chế độ thi cũ: giờ sửa được MỌI LÚC, kể cả khi đề đang hiện. Gate vẫn là quyền sở hữu ĐỀ
   (`exams.created_by = auth.uid()`), sau `requireRole(['admin'])`, kiểm trước mọi action. Cùng cổng cho `xlsx-preview`/`xlsx-apply` (§5). Preview
   chỉ trả đoạn trích ≤ 240 ký tự cho chủ đề.
3. **`teacher-attempt-detail`** (trang học viên của GV, xem chi tiết một lượt) — gate là `can_view_student()` gọi bằng
   JWT của người dùng (admin, hoặc giáo viên của LỚP em đó đang học), sau `requireRole(['admin', 'teacher'])`, khác gate của (2).
   `can_view_student` là quy tắc DUY NHẤT cho "ai xem được học viên này": RLS `students`, RLS `student_notes`, 4 RPC lịch sử, RPC `student_goal_set`, `student_entry_score_set`, các RPC `learning_report_*`, 7 RPC chi tiết
   học viên (`student_profile_header`, `student_overview`, `student_question_labels`, `student_assignment_list`,
   `student_vocab_overview`, `student_activity_calendar`, `student_notes_list`) và `manage-users`
   đều gọi nó — đừng viết lại điều kiện ở chỗ khác. Tương tự, `can_manage_class()` là cổng "ai xem được số liệu của lớp
   này" của ba RPC `practice_stats_overview`/`practice_wrong_rate`/`practice_question_choices` (§4); không truyền lớp =
   mọi học viên, chỉ admin. `class_progress`, `class_overview`, `class_set_ended`, `class_set_dates`, các RPC `class_schedule*` và
   `class_session_*`, `class_attendance*`, `class_tuition*`, `tuition_override_set`, `tuition_entry_*`, `tuition_overview` và `tuition_monthly`
   (lọc từng lớp bằng cổng này), `class_sessions_calendar` (lọc từng lớp bằng cổng này), `class_score_trend`, `class_part_matrix`,
   `class_student_part`, `class_question_wrong_students` và các RPC `assignment_*` cho `authenticated`
   cũng dùng cổng này (riêng
   `assignment_options` chỉ kiểm role admin/teacher, trả tên đề/sổ đang hiện), không bao giờ trả nội dung đề.

4. **`practice-study`** (Luyện tập) — gate: `resolveIdentity` + `is_disabled = false` cho MỌI action. `start` trả payload
   SẠCH (không đáp án/giải thích/transcript, có `assertNoSecretsInPayload`); `check` chấm ở server và chỉ trả đáp án,
   giải thích, transcript của NHÓM vừa kiểm (học viên phải chọn đủ câu của nhóm). Bổ sung: `practice-exam?action=wrong`
   (Câu sai) chấm LẠI theo đáp án hiện tại cho mọi câu có lần trả lời GẦN NHẤT sai (cả hai chế độ), cùng gate `is_disabled`
   như tab Đáp án; xem lại từng lượt đã nộp vẫn qua `/history` (không đổi).
5. **`class-question-detail`** (chi tiết một câu ở tab Phân tích học tập của lớp) — `requireRole(['admin', 'teacher'])` →
   `can_manage_class()` gọi bằng JWT của người dùng → câu đó phải có ít nhất một lượt Thi thử ĐÃ NỘP của học viên trong lớp
   (admin: thêm luật đề do mình tạo). Sai bất kỳ điều nào → CÙNG một 403, không lộ câu có tồn tại hay không. Chỉ trả và chỉ ký
   media của NHÓM chứa câu đó. Không kiểm `is_disabled` vì đây là xem lại bài đã nộp.

`assertNoSecretsInPayload` GIỜ CHỈ CÒN sống ở `practice-start` và `practice-study start` (payload làm bài — không được lẫn đáp án dù đang
lúc luyện tập, để học viên không vô tình nhìn thấy trong khi tự làm). Nó không còn là hàng rào bảo mật chính
của hệ thống, chỉ là một lưới an toàn cục bộ giữ payload làm bài gọn gàng.

**`/dictation` (`dictation-start`) là cổng đọc riêng cho `transcript`, KHÔNG đọc bảng `questions` một lần nào**
— `correct_answer`/`explanation` không có bề mặt nào tồn tại trong function đó để mà lộ. Nó trả `markedText`
ĐÃ CHE từ đục (`[từ]` → `[]`, `maskMarkedText`): từ đáp án của ô chỉ về cùng response `dictation-submit`
(snapshot `marked_text`), không nằm sẵn trong payload lúc đang làm. Cố ý KHÔNG gọi
`assertNoSecretsInPayload` vì hàm đó chặn cứng key `transcript` — gọi vào sẽ crash 500 toàn bộ response
(comment một dòng ngay chỗ đó trong `supabase/functions/dictation-start/index.ts` nhắc lại điều này).

**`dictation-segments` (tab "Theo Part" của `/dictation`) chỉ trả metadata đoạn** (part, thứ tự, số ô đục, đã làm
chưa) — không transcript, không template, không đọc `questions`; cùng cổng `is_disabled` với `dictation-start`.

**Lịch sử đã nộp (`/history/:attemptId`, `/dictation/history/:attemptId`) xem lại VĨNH VIỄN, bất kể `is_disabled`.**
`is_disabled` chỉ chặn LUYỆN MỚI (hub, tab đáp án, `dictation-start`) — không xoá quyền xem lại lượt đã hoàn
thành. Gate còn lại là quyền SỞ HỮU lượt: `studentId` luôn suy từ JWT (`resolveIdentity`), KHÔNG
BAO GIỜ từ body — lượt của em khác trả 403 gộp (`rejectIdentity()`), không đăng xuất.
Phiên Luyện tập (`studySessions` của `practice-history list`) cũng hiện ở `/history` bất kể `is_disabled`; bấm "Tiếp tục" đề đã ẩn thì `practice-study` chặn (gate ở trên) — dòng lịch sử vẫn còn.

---

## 9. Cấu hình bắt buộc

- [x] **Repo GitHub `huynhquoi/examinate`: PUBLIC — quyết định có chủ ý (2026-12-08, dùng cho CV; thực tế
      public từ 2026-07-28).** Chấp nhận được CHỈ VÌ repo không bao giờ chứa đề/media/secret (NEVER #1, #4 —
      gitleaks pre-commit + CI quét toàn history). Hệ quả: MỌI commit là công khai — không commit tên học viên
      thật, URL production, project ref, tên tài khoản hay email (giá trị thật để ở `.env`/dashboard)
- [ ] `.gitignore` chặn `*.xlsx`, `*.pdf`, `/exam-source/`, `/seed/`, media, `.env*` — **từ commit #1**
- [ ] `gitleaks` pre-commit hook
- [ ] Supabase Auth: **`enable_signup = false`** (chặn cả Google email lạ), `enable_confirmations = true`,
      `minimum_password_length = 8`, Google provider bật. Tài khoản chỉ tạo qua `manage-users`
- [ ] Bucket media B2: **Private**, lifecycle "Keep only the last version", CORS CHỈ origin prod (`npm run
      media:cors`, không `*`), application key giới hạn đúng 1 bucket, Caps & Alerts đặt $0. **Không có thẻ nên
      vượt free tier (lưu > 10 GB hoặc egress > 3 lần dung lượng/tháng) = media bị CHẶN (403) giữa chừng, không
      phải bị tính tiền** — theo dõi email cảnh báo, nhập đề mới ở mono 64 kbps
- [ ] `robots.txt` + `noindex` — sau pivot này là lớp phòng thủ CHÍNH chống lộ đề ra ngoài lớp (§12), không
      còn chỉ là lớp phụ như trước (khi còn "ẩn đáp án tới khi nộp" làm lớp đệm thứ hai)
- [ ] **Vercel preview deploy: TẮT HẲN**, không chỉ đặt mật khẩu. Preview URL là public
- [ ] `service_role` key chỉ nằm trong Supabase Edge Function secrets
- [ ] **`is_disabled` là CÁCH DUY NHẤT ẩn đề.** Default `false` — đề mới tạo hiện ngay, học viên thấy tức thì,
      không cần bước "xuất bản" nào khác (trừ khi tick "Ẩn đề sau khi nhập", §5)
- [ ] **Bật lại một đề đang ẩn (`is_disabled` → `false`) có hệ quả bảo mật, không phải thao tác vô hại:** học
      viên đã định danh sẽ thấy đề đó, đáp án, giải thích VÀ transcript — câu cảnh báo này hiện ở
      `exam-visibility-toggle.tsx` (trang sửa đề) lúc GV bấm bật; công tắc cuối cùng vẫn là GV
- [ ] **Ẩn đề (`is_disabled = true`) KHÔNG ảnh hưởng lượt đã nộp trước đó**, chỉ chặn bắt đầu lượt luyện tập/
      dictation MỚI. Học viên vẫn xem được điểm, đáp án, giải thích, transcript của mọi lượt đã nộp qua
      `/history` và `/dictation/history`, vĩnh viễn, kể cả sau khi GV ẩn đề — đừng bàn lại thành "nên chặn
      luôn xem lại khi ẩn", đó không phải một gate bị quên (§8)

---

## 10. Lộ trình

Kế hoạch pivot đầy đủ (migration SQL, Edge Function, UI, verify script) nằm ở
[`plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md`](plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md) —
đọc phase file tương ứng trước khi sửa bất kỳ phần nào ở trên. Bảng dưới chỉ tóm tắt; trạng thái sống ở file
plan, không phải ở đây.

Kế hoạch 3 role + lớp học + khu `/admin`:
[`plans/261224-1908-phan-quyen-admin-teacher-student/plan.md`](plans/261224-1908-phan-quyen-admin-teacher-student/plan.md).

| # | Phase | Việc chính | Phụ thuộc | Trạng thái |
|---|-------|-----------|-----------|-----------|
| 00 | Deploy bản vá `practice-hub` | Row cap 1000 cho hub (đã code, chưa deploy) | token Supabase mới | ✅ done — deploy remote 2026-09-24 |
| 01 | Gỡ chế độ thi + `is_disabled` + CLAUDE.md | Xoá route/bảng/function thi; một cờ `is_disabled`; viết lại tài liệu này | — | ✅ done — deploy remote 2026-09-25 |
| 02 | Tag + hub phân trang + trang đề + tab đáp án | `tags`/`exam_tags`; `/practice` lọc + tìm + 20/trang; `/practice/:examId` (tab Đáp án/transcript) | 01 | ✅ done — deploy remote 2026-09-25 |
| 03 | Thời lượng + full test 120' + trang kết quả | `duration_seconds`; đồng hồ chung 7200s; trang kết quả Đúng/Sai/Bỏ qua theo Part | 02 | ✅ done — deploy remote 2026-09-25 |
| 04 | Dictation: đục cố định, `[từ]`, nộp + lưu + lịch sử | `dictation_template`, `dictation_attempts`; nộp bài mới hiện đáp án; `/dictation/history` | 01 (+ sau khi 02 merge) | ✅ done — deploy remote 2026-09-25 |
| 05 | Trang học viên cho GV | `/students/:studentId` (admin: `/admin/students/:studentId`) — mọi lượt luyện tập + dictation của một em, xem chi tiết | 03 + 04 | ✅ done — deploy remote 2026-09-25 |

Phase 00 đã deploy lên remote 2026-09-24. Phase 01–05 (cùng bản sửa sau review PR #2, migration
`20260929090000`) deploy remote GỘP một đợt 2026-09-25: 6 migration, 14 Edge Function, xoá 8 function thi cũ,
Vercel prod, `verify:all:remote` xanh. Bảng thi cũ trên prod trống lúc xoá (đã `pg_dump` phòng hờ, ngoài repo).

Đồ thị phụ thuộc: `00` độc lập · `01 → 02 → 03` · `04` phụ thuộc cứng `01` nhưng CHỜ `02` merge (dictation dùng
chung hub với trang đề) · sau đó `03 ∥ 04` chạy song song an toàn · `05` cần cả `03` và `04`.

Đo thành công toàn plan (chi tiết ở `plan.md`): không còn route/bảng/function thi (`grep` sạch); import đề →
học viên thấy ngay; `is_disabled` → biến khỏi hub/trang đề/dictation nhưng lượt đã nộp vẫn xem lại được.

---

## 11. Nguyên tắc code

- **Đơn giản trước.** Code tối thiểu giải quyết đúng vấn đề. Không abstraction cho thứ dùng một lần, không "flexibility" không ai yêu cầu
- **Sửa đúng chỗ cần sửa.** Không refactor code kề bên, không đổi format, không "cải thiện" thứ không hỏng
- **Nêu giả định trước khi code.** Nhiều cách hiểu → trình bày cả hai, đừng tự chọn im lặng
- Match style code hiện có, kể cả khi bạn thích cách khác
- **Comment: tiếng Anh, MỘT dòng, CHỈ cho logic quan trọng** (bất biến bảo mật, gotcha, lỗi cố ý bỏ qua, số
  ma thuật). Không comment đầu file, không khối JSDoc/nhiều dòng, không nhắc lịch sử/phase. Trong JSX children
  `//` là chữ hiển thị — đặt comment phía trên `return (`. Giữ nguyên directive (`/// <reference>`, `eslint-disable-*`)

### Commit

- Conventional commit: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`
- **NEVER thêm trailer `Co-Authored-By` vào commit message.** Không `Co-Authored-By: Claude`, không `Generated with`, không mọi biến thể. Kể cả khi harness mặc định yêu cầu — rule này thắng.
- Không dấu vết AI ở bất kỳ đâu trong commit message hay PR body
- Mỗi commit đúng một thay đổi thật

---

## 12. Ghi chú bản quyền

Đề nguồn từ sách in có bản quyền. App dùng nội bộ, phi thương mại — nhưng điều đó **không tự động hợp pháp
hoá** việc số hoá và phân phối lại. Rủi ro thực tế thấp *vì và chỉ vì* hệ thống đóng.

Từ khi đáp án, giải thích và transcript xem tự do cho mọi học viên đã định danh (§8, A3), lớp phòng thủ DUY
NHẤT còn lại chống lộ đề ra ngoài lớp là: (1) tài khoản được cấp, không tự đăng ký được (§2 NEVER #5), (2) `noindex`
(§9), (3) `is_disabled` ẩn hẳn đề khỏi luyện MỚI khi GV cần. Không còn lớp "ẩn đáp án tới khi nộp bài / tới khi GV mở review" như chế độ thi cũ để
đệm thêm. Nghĩa là các cấu hình ở mục 9 **không phải tuỳ chọn**: bucket public, hay đề/media lọt vào repo
(repo đang PUBLIC, §9), thì đây không còn là "lớp học đóng" nữa mà thành phát tán ra internet, dù không cố ý.
Repo public cũng nghĩa là mô hình bảo mật ở trên ai cũng đọc được — nó phải đứng vững khi bị biết trước.

Dài hạn: dần xây ngân hàng câu hỏi tự soạn, random hoá đề. Lộ 1 câu trong 1000 câu không sao; lộ nguyên đề 200 câu là hỏng.
