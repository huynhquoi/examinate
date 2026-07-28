# Phase 05 — UI Reading (Part 5–7) + đồng bộ đáp án

## Context Links
- [plan.md](plan.md) · [Phase 04](phase-04-start-attempt-edge-function.md)
- [CLAUDE.md §7 — Lưu đáp án và đồng bộ](../../CLAUDE.md)

## Overview
- **Priority:** Cao
- **Status:** ⬜ pending
- **Effort:** L
- Màn hình làm bài Reading + cơ chế localStorage/snapshot. Cơ chế lưu ở đây dùng lại nguyên cho Listening ở phase 07.

## Key Insights

- **localStorage là nơi làm việc, server chỉ nhận snapshot thưa.** Không ghi từng câu lên server.
- **`localStorage`, KHÔNG `sessionStorage`** — sessionStorage chết khi đóng tab, đúng cái tình huống ta đang phòng.
- **`beforeunload` không đáng tin.** Browser crash hoặc bị kill thì không bắn. Đó là lý do vẫn giữ nhịp 120s chứ không chỉ dựa vào sự kiện.
- Gửi **toàn bộ map đáp án**, không phải delta. Đơn giản hơn, và làm cho `sync-answers` idempotent tự nhiên.
- Reading tự do di chuyển giữa Part 5–7. Không khoá thứ tự.
- `question_groups` dùng chung cho mọi part → component render group không cần if-else theo part.
- **KHÔNG dùng TanStack Query ở phase này.** Nguồn sự thật là localStorage, không phải server cache. `fetch` thuần + các hook dưới đây. `QueryClientProvider` chỉ tồn tại trong subtree `/teacher` (phase 08) → route này về mặt cấu trúc không chạm được.

## Requirements

**Functional**
- Nhập token qua URL `/t/:token`, gọi `start-attempt`
- Render Part 5 (1 câu/group), Part 6 (passage + 4 câu), Part 7 (passage(s)/ảnh + n câu)
- Chọn đáp án → ghi localStorage tức thì
- Snapshot lên server theo 5 trigger
- Đồng hồ đếm ngược hiển thị (chỉ hiển thị — server mới là nguồn sự thật)
- Bảng điều hướng 100 câu, đánh dấu câu đã/chưa trả lời
- Nút nộp bài + xác nhận

**Non-functional**
- F5 khôi phục tức thì, không đợi round-trip
- Mất mạng tạm thời không chặn thao tác chọn đáp án

## Architecture

```
chọn đáp án ──> setState ──> localStorage.setItem  (đồng bộ, tức thì)
                    │
                    └──> đánh dấu dirty

trigger ──┬── mỗi 120s (setInterval)
          ├── chuyển section
          ├── visibilitychange → hidden
          ├── beforeunload
          └── submit
                    │
                    └──> POST sync-answers { token, answers: {qid: 'A'} }
                                │
                                └──> upsert attempt_answers, server đóng dấu server_synced_at
```

Khôi phục khi mở lại: `merge(localStorage, savedAnswers từ start-attempt)`.
**Quy tắc merge:** localStorage thắng nếu có, vì nó luôn mới hơn hoặc bằng server. Mở trên máy khác thì localStorage rỗng → dùng server.

## Related Code Files

**Tạo mới**
- `supabase/functions/sync-answers/index.ts`
- `src/features/exam/use-answer-store.ts` — hook: state + localStorage + dirty flag
- `src/features/exam/use-answer-sync.ts` — hook: 5 trigger, gọi Edge Function
- `src/features/exam/use-exam-timer.ts` — đếm ngược hiển thị
- `src/features/exam/components/question-group.tsx` — render 1 group, mọi part
- `src/features/exam/components/answer-options.tsx` — A/B/C/D, ẩn D khi null
- `src/features/exam/components/question-navigator.tsx`
- `src/features/exam/components/passage-panel.tsx`
- `src/routes/take-exam.tsx`

Giữ mỗi file dưới 200 dòng.

## Implementation Steps

1. `sync-answers` Edge Function:
   - Input `{ token, answers: Record<questionId, 'A'|'B'|'C'|'D'> }`
   - Verify token + status `in_progress` (dùng lại `attempt-state.ts` từ phase 04)
   - `upsert` theo PK `(attempt_id, question_id)`, set `server_synced_at = now()`
   - **Bỏ qua mọi `answered_at` client gửi** (CLAUDE.md NEVER #4)
   - Idempotent: gửi lại cùng batch 2 lần cho cùng kết quả
   - Quá deadline → vẫn nhận (không ghi đè), nhưng `server_synced_at` sẽ nằm sau deadline → phase 06 tự loại
2. `use-answer-store.ts` — key localStorage: `examinate:answers:{attemptId}`. Ghi đồng bộ ngay trong handler, không debounce.
3. `use-answer-sync.ts` — 5 trigger. Dùng `navigator.sendBeacon` cho `beforeunload` (fetch thường bị huỷ khi trang đóng).
4. `question-group.tsx` — nhận `group` + `questions`, render:
   - `image_url` → ảnh (Part 1, Part 7)
   - `passages` → panel văn bản (Part 6, 7)
   - danh sách câu + options
   Không if-else theo part.
5. `answer-options.tsx` — `option_d === null` → chỉ render A/B/C.
6. `use-exam-timer.ts` — nhận deadline từ server, đếm ngược. Khi hết → chuyển section hoặc auto-submit.
7. `take-exam.tsx` — điều phối, xử lý trạng thái loading/lỗi/hết hạn.

## Todo List

- [ ] `sync-answers` idempotent (test gửi 2 lần)
- [ ] `sync-answers` bỏ qua `answered_at` client gửi
- [ ] localStorage ghi đồng bộ, không debounce
- [ ] 5 trigger đầy đủ, `beforeunload` dùng `sendBeacon`
- [ ] Render đúng Part 5, 6, 7
- [ ] Part 2 chỉ 3 options (chuẩn bị sẵn cho phase 07)
- [ ] Navigator 100 câu, đánh dấu đã trả lời
- [ ] Merge localStorage ↔ server đúng thứ tự ưu tiên
- [ ] Đồng hồ khớp deadline server (sai lệch < 2s)

## Success Criteria

- Làm hết 100 câu Reading, F5 nhiều lần → không mất đáp án nào
- Kill tab đột ngột (không cho `beforeunload` chạy), mở lại trên **máy khác** → còn bài tới snapshot gần nhất (≤ 2 phút)
- Ngắt mạng, chọn tiếp 10 câu, nối mạng lại → snapshot kế tiếp đẩy đủ cả 10
- Gửi cùng payload `sync-answers` 2 lần → DB không đổi ở lần 2
- Gửi `answered_at` giả (lùi 1 tiếng) → DB lưu `server_synced_at = now`, không phải giá trị giả

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| `beforeunload` không bắn khi crash | Nhịp 120s là lớp chính, sự kiện chỉ là bonus |
| `fetch` bị huỷ trong `beforeunload` | Dùng `navigator.sendBeacon` |
| localStorage đầy hoặc bị chặn (private mode) | Try/catch, degrade sang state trong memory + tăng nhịp sync lên 30s, cảnh báo HS |
| Merge sai chiều → server ghi đè localStorage mới hơn | Quy tắc rõ: localStorage thắng khi có |
| Đồng hồ client lệch giờ máy HS | Đếm ngược tính từ `Date.now()` lệch chuẩn theo offset server trả về lúc `start-attempt` |

## Security Considerations

- localStorage chỉ chứa lựa chọn của chính HS. **Không chứa `correct_answer`** → không vi phạm NEVER #1.
- Xoá localStorage sau khi submit thành công.
- `sync-answers` không trả về gì ngoài `{ ok: true, syncedCount }` — không phản chiếu dữ liệu đề.

## Next Steps
→ [Phase 06 — Chấm điểm + clamp + cron](phase-06-submit-grading-and-cron.md)
