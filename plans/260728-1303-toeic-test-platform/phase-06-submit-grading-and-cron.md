# Phase 06 — `submit-attempt` + chấm điểm + clamp + cron auto-grade

## Context Links
- [plan.md](plan.md) · [Phase 05](phase-05-reading-ui-and-answer-sync.md)
- [CLAUDE.md §7 — Hết giờ / bỏ dở](../../CLAUDE.md), §2 NEVER #3/#4/#9

## Overview
- **Priority:** Cao — **đây là mốc ship thật**
- **Status:** ⬜ pending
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

- [ ] `grade_attempt` plpgsql, có `FOR UPDATE`, idempotent
- [ ] `SECURITY DEFINER` + revoke execute khỏi anon/authenticated
- [ ] Clamp dùng `server_synced_at`, không dùng `answered_at`
- [ ] Tra `score_conversion`, KHÔNG nhân 5
- [ ] `cron.schedule` chạy mỗi 5 phút
- [ ] `submit-attempt` gọi RPC, không tự chấm
- [ ] Submit 2 lần → lần 2 no-op
- [ ] Xoá localStorage sau submit thành công

## Success Criteria

- Giả lập quá giờ: sync 10 câu sau deadline → 10 câu đó `is_correct` NULL, không tính vào raw
- Giả lập bỏ dở: attempt `in_progress` quá hạn → sau ≤ 5 phút cron chuyển `submitted`, có điểm cho phần đã sync
- Submit 2 lần liên tiếp → điểm không đổi, `submitted_at` không đổi
- Raw 100/100 → scaled 495 mỗi section, tổng 990 (đối chiếu bảng)
- `EXECUTE grade_attempt` bằng anon key → permission denied
- Chạy cron thủ công 2 lần trên cùng attempt → kết quả không đổi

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
