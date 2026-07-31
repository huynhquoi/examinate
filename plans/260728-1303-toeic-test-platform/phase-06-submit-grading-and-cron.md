# Phase 06 — `submit-attempt` + chấm điểm + clamp + cron auto-grade

## Context Links
- [plan.md](plan.md) · [Phase 05](phase-05-reading-ui-and-answer-sync.md)
- [CLAUDE.md §7 — Hết giờ / bỏ dở](../../CLAUDE.md), §2 NEVER #3/#4/#9

## Overview
- **Priority:** Cao — **đây là mốc ship thật**
- **Status:** 🟢 xong (2026-07-31) — `verify:all` 19 suite · 401 PASS · 0 FAIL
- **Effort:** M
- Xong phase này là có bài thi Reading-only hoàn chỉnh, chấm được điểm, tổ chức thi thật với lớp được ngay.

## Key Insights

- **Chấm điểm viết thành plpgsql function, không viết trong Edge Function.** Cả `submit-attempt` lẫn cron cùng gọi một hàm — một implementation, hai đường vào. Viết 2 lần là chắc chắn lệch.
- Chấm điểm là SQL thuần: đếm câu đúng, join `score_conversion`. Không cần rời khỏi Postgres.
- **Clamp theo `server_synced_at`, không phải `answered_at`.** Client tự khai `answered_at` → không cưỡng chế được (NEVER #4).
- **Không reject submit muộn.** Reject = mất trắng 2 tiếng của học sinh. Nhận, rồi chỉ chấm phần hợp lệ.
- `pg_cron` bật sẵn trên mọi project Supabase kể cả free tier — không cần setup, không cần ticket. Cron gọi thẳng plpgsql function, **không cần `pg_net`, không cần hop qua Edge Function**.
- **NEVER tính điểm bằng `số câu đúng × 5`.** Tra bảng `score_conversion`.

## Requirements

**Functional**
- `submit-attempt`: nhận snapshot cuối, chấm, chuyển `submitted`
- Clamp: chỉ tính câu có `server_synced_at <= deadline + 30s grace`
- Tính `raw_listening`, `raw_reading` → tra bảng → `scaled_*` → `total_score`
- Ghi `is_correct` cho từng câu (phục vụ trang xem lại)
- Cron mỗi 5 phút: quét attempt `in_progress` quá hạn → tự chấm → `submitted`
- Submit 2 lần → lần 2 no-op, không chấm lại

**Non-functional**
- Chấm 200 câu < 1s
- Cron idempotent, chạy trùng không hỏng dữ liệu

## Architecture

```
                    ┌─────────────────────────────┐
submit-attempt ────>│  grade_attempt(attempt_id)  │<──── cron mỗi 5 phút
(Edge Function)     │        plpgsql              │      (pg_cron)
                    └─────────────────────────────┘
                                  │
                    1. tính deadline mỗi section
                    2. UPDATE attempt_answers SET is_correct
                       WHERE server_synced_at <= deadline + 30s
                    3. đếm raw_listening / raw_reading
                    4. JOIN score_conversion → scaled
                    5. UPDATE exam_attempts: điểm + status='submitted' + submitted_at
```

Deadline:
- `listening_deadline = listening_started_at + duration_listening + stall_credit_seconds`
- `reading_deadline = reading_started_at + duration_reading`
- Grace 30s cộng thêm **chỉ khi chấm**, không hiển thị cho HS.

## Related Code Files

**Tạo mới**
- `supabase/migrations/0003_grade_attempt_function.sql` — plpgsql `grade_attempt(uuid)`
- `supabase/migrations/0004_cron_auto_grade.sql` — `cron.schedule`
- `supabase/functions/submit-attempt/index.ts`
- `src/features/exam/components/submit-dialog.tsx`

## Implementation Steps

1. `grade_attempt(p_attempt_id uuid) RETURNS void` — plpgsql:
   ```sql
   -- pseudo
   SELECT ... INTO v_attempt FROM exam_attempts WHERE id = p_attempt_id FOR UPDATE;
   IF v_attempt.status = 'submitted' THEN RETURN; END IF;  -- idempotent

   v_l_deadline := v_attempt.listening_started_at
                 + (v_exam.duration_listening || ' seconds')::interval
                 + (v_attempt.stall_credit_seconds || ' seconds')::interval
                 + interval '30 seconds';
   v_r_deadline := v_attempt.reading_started_at
                 + (v_exam.duration_reading || ' seconds')::interval
                 + interval '30 seconds';

   UPDATE attempt_answers aa SET is_correct = (aa.selected = q.correct_answer)
     FROM questions q WHERE q.id = aa.question_id AND aa.attempt_id = p_attempt_id
       AND aa.server_synced_at <= CASE WHEN q.question_no <= 100
                                       THEN v_l_deadline ELSE v_r_deadline END;
   -- câu không thoả điều kiện: is_correct để NULL → không tính

   -- đếm, tra score_conversion, UPDATE exam_attempts
   ```
   `FOR UPDATE` chặn race giữa submit và cron chạy cùng lúc.
2. `SECURITY DEFINER` cho hàm này (nó phải đọc `questions.correct_answer`), `REVOKE EXECUTE FROM PUBLIC, anon, authenticated`.
3. Migration `0004`:
   ```sql
   SELECT cron.schedule(
     'auto-grade-expired-attempts', '*/5 * * * *',
     $$ SELECT grade_attempt(id) FROM exam_attempts
        WHERE status = 'in_progress'
          AND reading_started_at IS NOT NULL
          AND now() > reading_started_at + interval '75 minutes' + interval '5 minutes' $$
   );
   ```
   Biên rộng hơn deadline thật để không cắt ngang HS đang nộp.
4. `submit-attempt` Edge Function:
   - Nhận `{ token, answers }` — snapshot cuối
   - Gọi `sync-answers` logic trước (hoặc upsert trực tiếp), rồi `rpc('grade_attempt')`
   - Trả `{ scaled_listening, scaled_reading, total_score, raw_* }`
   - **Không trả `correct_answer`** — trang xem lại là việc của phase 09
5. `submit-dialog.tsx` — cảnh báo số câu chưa trả lời, xác nhận, gọi submit, xoá localStorage khi thành công.

## Todo List

- [x] `grade_attempt` plpgsql, có `FOR UPDATE`, idempotent
- [x] `SECURITY DEFINER` + revoke execute khỏi anon/authenticated
- [x] Clamp dùng `server_synced_at`, không dùng `answered_at`
- [x] Tra `score_conversion`, KHÔNG nhân 5
- [x] `cron.schedule` chạy mỗi 5 phút
- [x] `submit-attempt` gọi RPC, không tự chấm
- [x] Submit 2 lần → lần 2 no-op
- [x] Xoá localStorage sau submit thành công

## Đã làm — lệch khỏi bản thiết kế

1. **Thêm `attempt_deadlines(uuid)`** — bản thiết kế để `grade_attempt` tự tính deadline
   inline, nghĩa là công thức tồn tại ở 3 bản (TS cho đồng hồ, SQL trong grade_attempt, và
   phép tính của cron). Gom phía SQL vào một hàm, rồi ràng TS ↔ SQL bằng
   `verify:deadline-parity`. Lệch deadline = chấm sai giờ, im lặng, cho cả lớp.
2. **`grade_expired_attempts()` thay vì nhét SQL vào chuỗi `cron.schedule`** — test được trực
   tiếp (không phải chờ 5 phút), và không lặp lại phép tính deadline trong một string literal.
   Bản thiết kế hardcode `interval '75 minutes'`; hàm đọc `exams.duration_reading`.
   Có thêm nhánh "bỏ dở giữa Listening" — thiếu nó thì attempt đó kẹt `in_progress` vĩnh viễn.
3. **Đề Reading-only → `total_score = NULL`** (không phải `5 + reading`). Cộng điểm sàn
   Listening vào là nói dối: ngụ ý học sinh ĐÃ thi phần nghe. Thêm nữa CHECK
   `total_score between 10 and 990` vỡ khi reading = 5 (học sinh không trả lời câu nào).
   UI hiện điểm theo TỪNG section thay vì khoá vào `total`.
4. **`score_conversion` thiếu dòng → RAISE `P0002`, attempt ở lại `in_progress`.** Hệ quả có
   chủ đích: nạp CSV xong, cron tự chấm cả lớp trong 5 phút, không cần thao tác tay.
5. **Tách `_shared/http.ts` + `_shared/attempt-answers.ts`** — `submit-attempt` là function
   thứ ba dùng cùng khối CORS/token/upsert. Hai bản còn chấp nhận được, ba bản là lúc một sửa
   đổi liên quan bảo mật sẽ sót một chỗ. (Xoá luôn finding M17 của bản review phase 01–05.)
6. **`flush()` trả `FlushResult` thay vì `boolean`, và CHỜ request đang bay** thay vì bỏ cuộc
   — sửa H7 của bản review. `doSubmit` không còn `flush()` trước nữa: `submit-attempt` tự ghi
   đáp án trước khi chấm nên gọi nó là đủ.
7. **`submit-dialog.tsx` không tạo mới** — `submit-confirm.tsx` đã làm ở phase 05.

## Bug đã bắt được

1. **PostgREST 14.15 không serialize được non-ASCII trong `raise exception`** → trả
   `text/plain "Something went wrong"` và mất sạch `code`/`message`/`hint`. Thông điệp tiếng
   Việt trong `grade_attempt` làm `submit-attempt` không đọc được `P0002`, tức không phân biệt
   nổi "chưa nạp bảng điểm" với "server hỏng". Đã đổi mọi `raise` sang ASCII. Chi tiết ở HANDOFF §2.
2. **Suite tự bắt 2 lỗi ngay lần chạy đầu**: bug (1) ở trên, và một phép thử ĐỐI CHỨNG do
   chính tôi viết sai (assert `error === null` trong khối chạy sau lúc dọn `score_conversion`).
3. **`grade_expired_attempts` ban đầu không cấp EXECUTE cho `service_role`** ("việc của cron
   thôi") → hàm thành không test được qua RPC. Cân lại thì đó là rào giả: `service_role` đã
   gọi được `grade_attempt` cho mọi attempt id. Đã cấp, và ghi rõ lý do trong migration.

## Success Criteria

Đã kiểm hết. Bảng quy đổi dùng trong test là bảng GIẢ **phi tuyến** (`grading-fixtures.ts`),
seed rồi dọn trong `finally` — bảng thật vẫn rỗng (HANDOFF §5). Phi tuyến là điều kiện để phép
thử phủ định NEVER #9 có ý nghĩa: bảng tuyến tính sẽ cho ra ĐÚNG kết quả của công thức bị cấm.

- [x] Quá giờ: câu sync sau deadline → `is_correct` NULL, không vào raw — *`verify:grade-attempt`,
      kiểm ở đúng 3 mốc biên: deadline−1s, −29s (trong grace), +1s*
- [x] Bỏ dở: attempt quá hạn → cron chuyển `submitted`, có điểm phần đã sync —
      *`verify:grade-cron`, gọi thẳng hàm cron gọi thay vì chờ 5 phút*
- [x] Submit 2 lần → điểm không đổi, `submitted_at` không đổi — *`verify:submit-attempt`*
- [x] Tra bảng chứ không nhân 5 — *`verify:grade-attempt`: assert `scaled ≠ raw×5`*
- [x] `EXECUTE grade_attempt` bằng anon key → 42501 — *`verify:grade-cron`, kèm đối chứng
      service_role không bị chặn*
- [x] Cron chạy 2 lần trên cùng attempt → kết quả không đổi — *`verify:grade-attempt` idempotent*
- [x] Deadline TS ↔ SQL khớp — *`verify:deadline-parity`; đã chứng minh guard bắt được drift
      (cố ý cộng stall credit vào Reading → FAIL, exit 1)*
- [x] Nộp bài trên browser thật → thấy điểm, localStorage được dọn, vào lại không thấy đề nữa

**Chưa kiểm được (cần dữ liệu thật):** "Raw 100/100 → scaled 495, tổng 990". Cần bảng quy đổi
THẬT từ sách nguồn; bảng giả trong test không có ý nghĩa đối chiếu ở tiêu chí này.

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| Race: HS submit đúng lúc cron chạy | `SELECT ... FOR UPDATE` + kiểm `status = 'submitted'` đầu hàm |
| Cron cắt ngang HS đang làm | Biên cron rộng hơn deadline thật 5 phút |
| `grade_attempt` là `SECURITY DEFINER` → nếu lộ quyền execute là lộ đường đọc đáp án gián tiếp | Revoke execute khỏi `PUBLIC`, `anon`, `authenticated`. Chỉ `service_role` và cron gọi được |
| Bảng `score_conversion` thiếu dòng cho một giá trị raw | Constraint: seed đủ 0–100 cho cả 2 section; hàm raise exception nếu không tìm thấy, không im lặng trả NULL |
| `duration_*` đọc từ `exams`, đề nhập sai duration | Migration set DEFAULT 2700/4500, importer không cho ghi đè |

## Security Considerations

- `grade_attempt` là chỗ duy nhất trong DB đọc `correct_answer` ngoài Edge Function. Quyền execute phải siết.
- Kết quả trả về client chỉ có điểm số, không có đáp án từng câu. Trang xem lại (phase 09) mới là nơi lộ, và chỉ khi GV mở.

## Chặn ngoài code

Cần `score_conversion` đã seed (phase 02).

## Next Steps
→ [Phase 07 — Audio layer Listening](phase-07-listening-audio-layer.md)
→ [Phase 09 — Kết quả + xem lại](phase-09-results-and-review.md) mở khoá sau phase này
