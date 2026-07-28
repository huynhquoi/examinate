# Phase 04 — Edge Function `start-attempt`

## Context Links
- [plan.md](plan.md) · [Phase 02](phase-02-schema-rls-seed.md) · [Phase 03](phase-03-excel-importer-validator.md)
- [CLAUDE.md §2 NEVER #1](../../CLAUDE.md), §6 Signed URL

## Overview
- **Priority:** Sống còn
- **Status:** ⬜ pending
- **Effort:** M
- Đổi token lấy đề. Đây là cổng duy nhất đề đi ra client — và là chỗ `correct_answer` phải chết.

## Key Insights

- **Strip `correct_answer` + `explanation` là bắt buộc, dù bảng đã deny-all RLS.** Edge Function chạy bằng `service_role` → nó đọc được cả 2 cột. Quên strip là lộ hết. RLS không cứu được ở đây.
- Cách an toàn nhất là **select tường minh danh sách cột**, không `select('*')` rồi delete. `select('*')` cộng với một cột mới thêm sau này = rò rỉ âm thầm.
- **Sinh cả 4 signed URL một lần duy nhất tại đây**, trả về cùng payload. Sinh lại mỗi render → query string đổi → cache bust → tải lại từ đầu.
- Function này cũng là nơi state machine của attempt chuyển `pending → in_progress`.

## Requirements

**Functional**
- Input: `{ token }`
- Verify token: tồn tại, chưa `expires_at`, status hợp lệ
- `pending` → set `in_progress`, đóng dấu `listening_started_at` hoặc `reading_started_at`
- `in_progress` → resume, trả state hiện tại + offset audio
- `submitted` → trả về chỉ điểm số (chuyển hướng sang trang kết quả)
- `expired` hoặc quá `expires_at` → từ chối
- Trả đề đã strip + 4 signed URL + deadline server tính
- Trả đáp án đã sync trước đó (phục vụ resume trên máy khác)

**Non-functional**
- Response không chứa chuỗi `correct_answer` / `explanation` ở bất kỳ đâu

## Architecture

```
POST /functions/v1/start-attempt   { token }
  │
  ├─ SELECT exam_attempts WHERE token = $1          (service_role)
  ├─ kiểm status + expires_at
  ├─ nếu pending: UPDATE status, *_started_at = now()
  ├─ SELECT question_groups + questions             ← CHỈ các cột an toàn
  ├─ createSignedUrl × 4, TTL 3h
  └─ trả { attempt, exam, groups, questions, audioUrls, deadlines, savedAnswers }
```

State machine:

```
pending ──(mở link)──> in_progress ──(submit)──> submitted
   │                        │
   │                        └──(cron quá hạn)──> submitted (auto-graded)
   └──(quá expires_at)──> expired
```

## Related Code Files

**Tạo mới**
- `supabase/functions/start-attempt/index.ts`
- `supabase/functions/_shared/exam-payload.ts` — hàm select cột an toàn, **dùng chung, một chỗ duy nhất**
- `supabase/functions/_shared/signed-urls.ts`
- `supabase/functions/_shared/attempt-state.ts` — kiểm status/deadline, dùng lại ở phase 06
- `scripts/verify-no-answer-leak.ts`

## Implementation Steps

1. `exam-payload.ts` — hằng số danh sách cột:
   ```ts
   export const SAFE_QUESTION_COLUMNS =
     'id, group_id, question_no, question_text, option_a, option_b, option_c, option_d'
   ```
   **Mọi query đề đi ra client BẮT BUỘC dùng hằng số này.** Không có ngoại lệ, không `select('*')`.
2. `attempt-state.ts` — hàm thuần: nhận attempt row + `now`, trả `{ phase, deadlines, isExpired }`.
   - `listening_deadline = listening_started_at + duration_listening + stall_credit_seconds`
   - `reading_deadline   = reading_started_at   + duration_reading`
   - Không cộng grace ở đây — grace chỉ áp lúc submit (phase 06).
3. `signed-urls.ts` — sinh 4 URL cho Part 1–4, TTL 3 giờ (`10800`s).
4. `index.ts` — ghép lại, xử lý cả 4 nhánh status.
5. Resume: trả `savedAnswers` từ `attempt_answers` + `audioOffsetSeconds = now - listening_started_at`.
6. `verify-no-answer-leak.ts` — gọi function thật, `JSON.stringify(response)`, grep `correct_answer|explanation`. **Đưa vào CI, không chỉ chạy tay một lần.**

## Todo List

- [ ] `SAFE_QUESTION_COLUMNS` là nguồn duy nhất, không có `select('*')` nào trong đường đề
- [ ] 4 nhánh status xử lý đúng
- [ ] Signed URL sinh 1 lần, TTL 3h
- [ ] `attempt-state.ts` là hàm thuần, có unit test
- [ ] Resume trả đúng `savedAnswers` + offset
- [ ] `verify-no-answer-leak.ts` pass và nằm trong CI
- [ ] Token sai / hết hạn → 403, không lộ thông tin gì thêm

## Success Criteria

- `curl` function với token hợp lệ, pipe qua `grep -c 'correct_answer'` → **0**. Cùng thế với `explanation` → 0.
- Test tương tự với `option_d` → phải > 0 (chứng minh payload thật sự có dữ liệu, không phải rỗng nên grep mới sạch)
- Token đã `submitted` → không trả câu hỏi
- Token quá `expires_at` → 403
- Gọi 2 lần liên tiếp → `listening_started_at` không bị ghi đè lần 2

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| **Thêm cột mới vào `questions` sau này → `select('*')` rò rỉ** | Không tồn tại `select('*')` trong đường đề; hằng số cột tường minh |
| Test grep pass vì payload rỗng | Success criteria có test đối chứng `option_d > 0` |
| Gọi lại `start-attempt` reset đồng hồ | Chỉ đóng dấu `*_started_at` khi nó đang NULL |
| Signed URL hết hạn giữa bài (HS thi 2 tiếng) | TTL 3h, dư 1 tiếng |

## Security Considerations

- Function chạy `service_role` — đây là code duy nhất chạm key đó ngoài cron. Review kỹ.
- Token trong body, không trong query string (query string vào access log).
- Rate limit đơn giản theo token: không cho gọi quá N lần/phút, tránh dò token bằng brute force. Token là UUID v4 nên không gian đủ lớn, nhưng rate limit vẫn nên có.
- Trả về lỗi chung chung khi token sai — không phân biệt "không tồn tại" với "hết hạn".

## Next Steps
→ [Phase 05 — UI Reading + đồng bộ đáp án](phase-05-reading-ui-and-answer-sync.md)
