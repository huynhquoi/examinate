# Biên bản thiết kế — Chế độ Luyện tập (Practice Mode)

**Ngày:** 2026-08-05 · **Lens:** CTO · **Trạng thái:** thiết kế đã chốt, chuyển sang lên plan

---

## Commission

Đề xuất ban đầu: "publish đề cho ai cũng có thể làm được, làm theo từng part, chỉ cần nhập tên học
sinh vào là có thể vào luyện đề". Qua trao đổi, thu hẹp lại đúng phạm vi:

- **Không phải public** — chỉ học sinh đã có sẵn trong roster (`students`) của GV. Gõ tên khớp roster.
- Một **trang riêng** (hub) hiện thẻ các đề GV đã bật luyện tập.
- Luyện được **theo từng part riêng lẻ**, hoặc chọn **"full test"** (giống cấu trúc thi thật: 45'
  Listening / 75' Reading).
- **Làm lại nhiều lần** — không giới hạn.
- **Đáp án + giải thích hiện ngay** sau khi nộp, không cần GV mở (khác hẳn thi thử).
- **GV xem được lịch sử luyện tập từng học sinh** — thống kê đúng/sai, câu hay sai nhất.
- Định danh: gõ tên **một lần**, trình duyệt nhớ (localStorage) cho các lượt sau.

## Verdict — tại sao KHÔNG tái dùng `exam_attempts`

`exam_attempts` được xây cho một bài thi **một lần, có giá trị chấm điểm** — nó cõng theo `clamp` +
`grace 30s` + `stall_credit` (cap 180s) + cron auto-grade + trigger `protect_submitted_attempt` cấm
xoá bài đã nộp ở mọi role. Luyện tập ngược lại hoàn toàn: **cho làm lại vô hạn, mất giữa chừng thì
làm phát khác** — không có gì để "cứu" hay tranh chấp.

Nhét luyện tập vào chung bảng bằng một cột `mode`/`link_type` là đúng cái bẫy "hai đường code cho
cùng một việc" mà quyết định #3 trong
[brainstorm-260805-1422-class-join-links.md](brainstorm-260805-1422-class-join-links.md) đã từ chối
(cờ `require_roster_match`) — ở đây còn nặng hơn vì phải if-else cả timer, cả unique constraint, cả
trigger, cả nơi hiện đáp án.

**→ `practice_attempts` + `practice_answers` — bảng MỚI, độc lập hoàn toàn.** 5 edge function thi
thật (`start-attempt`, `sync-answers`, `submit-attempt`, `start-listening`, `report-stall`) +
`grade_attempt` + cron auto-grade: **không đụng dòng nào.** Full-test luyện tập cũng đi qua bảng
mới này (quét hết mọi group thay vì 1 part), tái dùng **hàm** sinh signed URL / tra bảng quy đổi chứ
không tái dùng **trạng thái** của hệ thi thật.

Đường thay thế đã cân nhắc: gắn `link_type = 'practice'` lên `exam_links` (cho nhiều lần, tự mở
review) để full-test luyện tập đi thẳng qua `/t/:token` có sẵn. Đỡ code hơn, nhưng bài luyện tập sẽ
lẫn vào bảng theo dõi thi thật của GV, và mượn `review_unlocked_at` cho một ngữ cảnh nó không sinh
ra để làm. **Bị loại.**

## Quyết định

| # | Quyết định | Lý do / hệ quả |
|---|---|---|
| 1 | Chỉ HS **có trong roster** (`students`), không phải ai cũng vào được | Giữ đúng mô hình "hệ thống đóng" §1/§12 CLAUDE.md — copyright risk chỉ nằm trong lớp thật |
| 2 | GV **bật/tắt luyện tập theo từng đề** — thêm cờ `practice_enabled` trên `exams` | Dùng chung dữ liệu đề với thi thử, không tách ngân hàng câu hỏi riêng. GV tự chọn đề nào (thường đề cũ đã hết chu kỳ thi thật) để mở |
| 3 | Bảng dữ liệu **hoàn toàn tách biệt** — `practice_attempts` + `practice_answers` | Không đụng bộ máy clamp/stall-credit/cron của hệ thi thật; luyện tập chấp nhận mất tiến trình khi có sự cố, không cần cơ chế "cứu" |
| 4 | Cho **làm lại vô hạn** — nhiều dòng `practice_attempts` cùng `(student_id, exam_id, part)` | Không có unique constraint kiểu `exam_attempts` |
| 5 | **Lịch sử giữ lại toàn bộ**, không ghi đè | GV xem tiến bộ theo thời gian, không chỉ lần gần nhất |
| 6 | **Đáp án + giải thích + transcript hiện ngay** sau khi nộp part đó | Ngoại lệ có chủ đích, phạm vi hẹp, cho NEVER #1 (CLAUDE.md) — chỉ áp dụng route luyện tập, chỉ sau khi đã nộp phần đó, không lộ trước hoặc lộ phần chưa làm |
| 7 | Timer: **HS tự set giờ** khi luyện theo part (không ép); chọn **"full test"** thì theo đúng cấu trúc thời gian thật | Luyện theo part là tự do, có thể luyện chậm để học; full test mô phỏng áp lực thi thật |
| 8 | Định danh: gõ tên **1 lần**, cấp token lưu localStorage cho các lượt sau | Cùng khuôn opaque-token đã dùng ở `exam_attempts.token` / `exam_links.slug` — không cần re-nhập tên mỗi lần vào đề khác |
| 9 | GV xem lịch sử + thống kê **theo từng học sinh** (đúng/sai, câu hay sai nhất) | Đúng phạm vi đã yêu cầu — thống kê toàn lớp gộp là mở rộng sau (YAGNI bây giờ) |

## Schema (phác thảo — chi tiết ở plan)

```sql
-- Cờ GV bật/tắt luyện tập cho từng đề
alter table exams add column practice_enabled boolean not null default false;

-- Một phiên luyện tập: một HS, một đề, một PART (hoặc scope='full')
create table practice_attempts (
  id                  uuid primary key default gen_random_uuid(),
  exam_id             uuid not null references exams (id) on delete restrict,
  student_id          uuid not null references students (id) on delete restrict,
  scope               text not null check (scope in ('full', 'part')),
  part                integer check (part between 1 and 7),  -- null khi scope='full'
  self_timer_seconds  integer,       -- null = không giới hạn; HS tự chọn khi scope='part'
  started_at          timestamptz not null default now(),
  submitted_at        timestamptz,
  raw_correct         integer,
  raw_total           integer,
  created_at          timestamptz not null default now()
);
-- KHÔNG unique (student_id, exam_id, part) — làm lại nhiều lần là point chính.
-- KHÔNG trigger protect-submitted — không có gì để bảo vệ.

create table practice_answers (
  attempt_id  uuid not null references practice_attempts (id) on delete cascade,
  question_id uuid not null references questions (id) on delete restrict,
  selected    text,
  is_correct  boolean,
  primary key (attempt_id, question_id)
);

-- Định danh nhẹ: đổi (tên khớp roster) lấy token dùng lại nhiều lần, nhiều đề.
create table practice_identity_tokens (
  token      uuid primary key default gen_random_uuid(),
  student_id uuid not null references students (id) on delete cascade,
  created_at timestamptz not null default now()
);
```

RLS cùng khuôn `exam_links`: `authenticated` (GV) toàn quyền qua `exams.created_by`; `anon` không có
quyền PostgREST trực tiếp, đi qua Edge Function bằng `service_role`.

## Rủi ro cần nhìn thẳng

| Risk | Mức | Ghi chú |
|---|---|---|
| Lộ đáp án nhanh hơn thi thử | Trung | Luyện hết các part của 1 đề = HS có toàn bộ đáp án 200 câu, không cần chờ GV mở. Giảm thiểu duy nhất là quyết định #2 (GV tự chọn đề nào mở, thường không phải đề đang dùng thi thật) |
| `practice_enabled` bật nhầm đề đang dùng thi thật cho lớp khác | Thấp-Trung | Cần cảnh báo UI rõ khi GV bật, không chỉ 1 click im lặng |
| Mất tiến trình giữa buổi luyện (mạng/tab đóng) | Thấp | Chấp nhận — luyện lại từ đầu, không cần resume-by-offset như hệ thi thật |
| Token định danh lộ (localStorage bị đọc) | Thấp | Rủi ro giới hạn: chỉ vào được trang luyện tập, không phải hệ thi thật, không có `correct_answer` để lộ ngoài phạm vi đã published |

## Câu chưa giải quyết (để plan cụ thể hoá)

1. Thống kê GV xem — chỉ per-student hay cần gộp toàn lớp sau này? (nghiêng: per-student trước)
2. Full-test luyện tập — có cần audio resume-by-offset khi reload, hay chấp nhận mất luôn phải làm
   lại? (nghiêng: mất luôn, vì đơn giản hoá đáng kể so với hệ thi thật)
3. Token `practice_identity_tokens` có cần hạn (expiry) không? (nghiêng: không cần, vĩnh viễn tới khi
   HS tự xoá localStorage — rủi ro thấp, xem bảng risk)
4. UI cảnh báo khi GV bật `practice_enabled` — nội dung cụ thể ra sao?
