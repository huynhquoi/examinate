# Biên bản thiết kế — Link lớp thay link từng em

**Ngày:** 2026-08-05 · **Lens:** CTO · **Trạng thái:** thiết kế đã chốt, chờ plan

---

## Commission

Hiện GV sinh **một link/token cho từng học sinh** ([use-attempts.ts:96-125](../../src/features/teacher/use-attempts.ts#L96-L125)),
rồi copy danh sách `Tên: link` dán Zalo ([token-link-list.tsx](../../src/features/teacher/components/token-link-list.tsx)).
30 em = 30 link phải phát đúng người. Bất tiện, và gửi lẫn là em này thi bài em khác.

Đề xuất: **sinh nhiều link lớp, xoá được, mỗi link hạn riêng; HS vào link phải nhập Họ và tên trước.**

## Verdict — "kiểm soát tốt hơn không?"

**Tiện hơn: rõ. Kiểm soát: kém hơn, không phải hơn.** Đừng tự nhủ ngược lại.

| | Link từng em | Link lớp + nhập tên |
|---|---|---|
| Ai vào được | chỉ người giữ secret riêng | bất kỳ ai có link, khai tên nào cũng được |
| Định danh chốt lúc nào | GV gán trước | HS tự khai lúc vào |
| GV phát link | 30 lần, dễ gửi lẫn | 1 lần |
| Rút khi lộ | 30 dòng | 1 nút |

Cái thật sự tốt lên là **kiểm soát vận hành của GV**, không phải định danh. Với lớp đóng 30 em thi
tại nhà, mối đe doạ thật là chép bài của nhau — cả hai mô hình đều không chặn. Nên mất mát này nhỏ,
**với điều kiện** có cửa chắn: roster + cap.

**Rủi ro MỚI, thật:** hiện `anon` chỉ ghi được *trong* attempt đã tồn tại. Có link lớp thì `anon`
**tạo được hàng mới** — endpoint ghi mở cho người vô danh. Link lộ mà không cap = bơm attempt rác.
Cap + hạn + check `is_published` là bắt buộc, không phải tuỳ chọn.

## Trục thiết kế

**Link là giấy vào cửa. Token attempt vẫn là credential phiên thi.**

```
/j/:slug ──nhập tên──> join-exam ──> token ──> /t/:token  (đường cũ, nguyên vẹn)
```

`join-exam` đổi link+tên → token attempt hiện có. Nên **5 edge function, logic giờ, clamp, cron,
chấm điểm, trang kết quả: không sửa một dòng.** Đây là lý do kỹ thuật mạnh nhất để làm theo hướng này.

## Paths đã xét

| Path | Kết luận |
|---|---|
| **Link lớp + roster gate** | ✅ CHỌN. Giữ FK `student_id` → downstream (chấm, CSV, kết quả) không đụng. GV vẫn bulk-import 1 lần (đã có). Chữa đúng cái đau: PHÁT link |
| Link lớp + tên tự do, tự tạo student | ✗ GV khỏi nhập roster, nhưng typo/biệt danh vào thẳng sổ điểm; `students` thành "ai đến thì có"; cần tool gộp tên |
| Cờ `require_roster_match` mỗi link | ✗ Hai đường code cho cùng một việc — vi phạm KISS, phải test cả hai nhánh |
| Mã ngắn 6 ký tự thay UUID | ✗ Vẫn 30 lần phát. Không giải quyết vấn đề đã hỏi |
| Waiting room (GV duyệt từng em) | ✗ GV phải trực máy suốt buổi. Quá tải vận hành cho thi tại nhà |

## Quyết định

| # | Quyết định | Lý do / hệ quả |
|---|---|---|
| 1 | Tên **phải khớp roster** GV đã nhập | Giữ FK `student_id`, downstream không đụng |
| 2 | **Nhập lại đúng tên = vào lại bài cũ** | Không cần PIN, không cần GV trực. Hệ quả: tên thành mật khẩu → **cấm liệt kê/autocomplete roster** |
| 3 | **`max_uses` + `revoked_at`** | Phanh cho endpoint ghi mở cho anon |
| 4 | **Bỏ hẳn đường sinh link từng em** | Link `max_uses = 1` làm được đúng việc đó → không mất năng lực nào |
| 5 | Khớp tên **chính xác** (hạ chữ thường + gộp khoảng trắng), KHÔNG bỏ dấu | Không cần `unaccent`, không có nguy cơ ghép sai người (Hòa/Hoa). Đổi lại: gõ lệch dấu là đứng ngoài → **bắt buộc thêm `useUpdateStudent`** làm van thoát |

### Lỗ mà quyết định #4 tạo ra, và cách bịt

Trigger `protect_submitted_attempt` chặn xoá bài đã nộp ở **mọi role, kể cả `service_role`**
([migration](../../supabase/migrations/20260731120000_protect_submitted_attempt.sql)). Nên nếu khoá
một-attempt-một-em theo ĐỀ, em nào nộp rồi là **vĩnh viễn không thi lại được**, GV không có đường cứu.

→ **Khoá theo LINK, không theo ĐỀ:** `unique (link_id, student_id)`. Cho thi lại = tạo link mới.
Đúng cái "sinh nhiều link" đã yêu cầu. Quyết định #4 chỉ đúng *vì* điều này.

## Schema

```sql
create table exam_links (
  id          uuid primary key default gen_random_uuid(),
  exam_id     uuid not null references exams (id) on delete restrict,
  slug        uuid not null unique default gen_random_uuid(),
  label       text,          -- "Lớp A1 — buổi chiều"
  class_label text,          -- nullable; set thì chỉ HS lớp đó join được
  expires_at  timestamptz not null,          -- CHỈ gác việc VÀO
  max_uses    integer not null check (max_uses between 1 and 200),
  uses        integer not null default 0 check (uses >= 0),
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  constraint uses_within_cap check (uses <= max_uses)
);
```

Không có `created_by` — quyền thừa hưởng từ đề, đúng khuôn RLS `exam_attempts`
([rls_policies.sql:58-73](../../supabase/migrations/20260728120100_rls_policies.sql#L58-L73)).
Ít một cột state là ít một đường lệch.

`exam_attempts` thêm `link_id uuid references exam_links (id) on delete restrict`
+ partial unique `(link_id, student_id) where link_id is not null`.
`restrict` để xoá link không kéo bài thi theo.

## Quy tắc join (RPC plpgsql, một transaction, `FOR UPDATE` trên hàng link)

```
link = slug; phải: tồn tại, revoked_at IS NULL, now < expires_at, uses < max_uses, đề is_published
student = khớp tên trong roster của chủ đề (+ class_label nếu link có) → không khớp: từ chối chung chung
1. có attempt CÙNG ĐỀ đang pending/in_progress, chưa quá expires_at → trả token đó, uses KHÔNG tăng
2. else có attempt dưới CHÍNH LINK NÀY → trả token đó (đã nộp → em ấy thấy điểm)
3. else → tạo attempt mới (link_id, student_id, expires_at = now + 2700 + 4500 + 30ph), uses += 1
```

Mỗi dòng bịt một lỗ:

| Dòng | Bịt gì |
|---|---|
| 1 | GV rút link giữa buổi rồi phát link mới → em đang làm **không mất bài** |
| 2 | Nộp rồi rejoin **không** được attempt trắng → không thi lại vô hạn trên cùng link |
| 3 | `uses` đếm **attempt sinh ra**, không đếm lần vào. Vào lại 5 lần không ăn cap |

`FOR UPDATE` + `uses++` cùng transaction với insert: 30 em bấm cùng lúc 14:00 là tình huống thật.
Cùng khuôn với `import_exam` / `edit_exam_group`.

## Ba thứ đi ngược trực giác — phải giữ

1. **KHÔNG autocomplete / KHÔNG liệt kê tên trên trang join.** Quyết định #2 làm tên thành mật khẩu;
   liệt kê roster = phát mật khẩu cả lớp. Match server-side, lỗi chung chung.
2. **Hạn link ≠ hạn bài thi.** Vào 14:55 với link đóng 15:00 vẫn được đủ 2 tiếng.
   `attempt.expires_at` tính từ lúc join, độc lập hạn link.
3. **`EXPIRY_PRESETS` (1h/6h/1 ngày) chuyển từ attempt sang link.** Ở attempt nó thành công thức cố định.

## Files

| Xoá | Thêm | Giữ nguyên |
|---|---|---|
| `components/token-link-list.tsx` | migration `exam_links` + `link_id` + RPC `join_exam_link` + RLS | `students.tsx` + bulk-import (roster giờ bắt buộc) |
| `useCreateAttempts` + `EXPIRY_PRESETS` | `functions/join-exam/` (`verify_jwt = false`) | 5 edge function thi, cron, chấm điểm, trang kết quả |
| khối "chọn HS + sinh link" ở `exam-attempts.tsx` | route `/j/:slug` → `routes/join-exam.tsx` | `/t/:token` |
| | `useExamLinks` / `useCreateLink` / `useRevokeLink` | |
| | `useUpdateStudent` (van thoát cho quyết định #5) | |

Docs cần sửa: `CLAUDE.md` §4 (schema), §10 bước 7, §9 (checklist cấu hình).

## Success criteria

- [ ] 1 link, 30 em join đồng thời → 30 attempt, `uses = 30`, không thừa không thiếu
- [ ] Em thứ 31 (cap 30) → từ chối
- [ ] Tên không có trong roster → từ chối, **thông báo không tiết lộ** tên nào có trong roster
- [ ] Đang làm bài, xoá localStorage, nhập lại tên → **đúng attempt cũ**, `uses` không tăng
- [ ] Join lúc link còn 2 phút → vẫn đủ 2h45
- [ ] Rút link giữa buổi → em đang làm vẫn thi tiếp được
- [ ] Nộp rồi rejoin cùng link → thấy điểm, KHÔNG có attempt mới
- [ ] Tạo link thứ 2 → em đã nộp join được, có attempt mới (thi lại)
- [ ] grep response `join-exam` → không có `correct_answer`

## Risks

| Risk | Mức | Giảm thiểu |
|---|---|---|
| Endpoint ghi mở cho anon | Cao | `max_uses` + hạn + `is_published` + RPC atomic |
| Chiếm bài bằng tên bạn cùng lớp | Trung | Chấp nhận (quyết định #2). Không liệt kê roster |
| Gõ lệch dấu → đứng ngoài giữa buổi thi | Trung | `useUpdateStudent` + trang join ghi rõ "gõ đúng như GV nhập, có dấu" |
| Race 30 em cùng lúc | Trung | `FOR UPDATE` + `uses_within_cap` CHECK ở DB |
| Migration trên DB đang có attempt cũ | Thấp | `link_id` nullable → attempt cũ vẫn hợp lệ |

## Câu chưa giải quyết

1. `max_uses` mặc định = số HS trong `class_label` của link, hay GV tự nhập? (nghiêng: auto-fill theo class, GV sửa được)
2. Link có cần `opens_at` để HS không vào sớm? (nghiêng: chưa — `is_published` đã làm được việc này)
3. GV có cần thấy "em X join từ 2 thiết bị" không? (nghiêng: chưa, YAGNI — nhưng là tín hiệu gian lận duy nhất mô hình này cho không)
