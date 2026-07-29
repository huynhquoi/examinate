# Phase 05 — UI Reading (Part 5–7) + đồng bộ đáp án

## Context Links
- [plan.md](plan.md) · [Phase 04](phase-04-start-attempt-edge-function.md)
- [CLAUDE.md §7 — Lưu đáp án và đồng bộ](../../CLAUDE.md)

## Overview
- **Priority:** Cao
- **Status:** 🟢 xong (2026-07-29) — `verify:all` 15 suite, exit 0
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

- [x] `sync-answers` idempotent (test gửi 2 lần)
- [x] `sync-answers` bỏ qua `answered_at` client gửi
- [x] localStorage ghi đồng bộ, không debounce
- [x] 5 trigger đầy đủ, `beforeunload` dùng `sendBeacon` (+ `pagehide` cho iOS Safari)
- [x] Render đúng Part 5, 6, 7
- [x] Part 2 chỉ 3 options (chuẩn bị sẵn cho phase 07)
- [x] Navigator 100 câu, đánh dấu đã trả lời
- [x] Merge localStorage ↔ server đúng thứ tự ưu tiên
- [x] Đồng hồ khớp deadline server (sai lệch < 2s)

## Đã làm — lệch khỏi bản thiết kế

1. **Tách hàm thuần ra khỏi hook** — `answer-storage.ts` và `timer-math.ts` không import React,
   nên test được bằng `tsx` từ Node như `attempt-state.ts` của phase 04. Bản thiết kế đặt hết
   trong hook; hook thì phải dựng cả React mới test được, và đây đúng là hai chỗ lỗi lệch-một-giây
   / sai-chiều-merge trú ẩn.
2. **Thêm `pagehide` bên cạnh `beforeunload`** — iOS Safari thường không bắn `beforeunload`.
3. **`sync-answers` lọc `question_id` theo `exam_id`** — FK chỉ kiểm "tồn tại", không kiểm
   "thuộc đề này". Câu lạ bị loại lẻ, không reject cả batch.
4. **`scripts/lib/verify-harness.ts`** — biến "test chính cái harness" (HANDOFF §6) từ thủ tục
   làm-tay thành phép thử thường trực, mà không in dòng `FAIL` giả trong lần chạy xanh.
5. **Nút nộp bài gọi `submit-attempt` THẬT** dù function thuộc phase 06 — 404 được dịch thành
   `SubmitNotDeployedError` và nói đúng sự thật với học sinh ("bài đã lưu, chức năng nộp chưa lên").
   Báo thành công giả sẽ làm học sinh đóng máy khi bài chưa chốt.
6. **`reading-exam.tsx` + `exam-header.tsx` + `submit-confirm.tsx`** ngoài danh sách file dự kiến —
   để `take-exam.tsx` chỉ còn lo vòng đời (loading/lỗi/phase) và mọi file dưới 200 dòng.

## Bug đã bắt được, và cái gì bắt được chúng

**Hai bug chỉ browser thật thấy** — cả hai sống qua typecheck, lint và 13 suite:

1. **Màn hình treo ở "Đang tải đề…" vĩnh viễn** — StrictMode tháo effect lần đầu (`alive = false`),
   lần chạy thứ hai bị ref chống-lặp chặn nên không bắn request mới → request duy nhất đang bay bị
   bỏ kết quả. Sửa: bỏ cờ `alive` (React 18 không còn cảnh báo setState sau unmount).
2. **`sendBeacon` bị CORS chặn** — Blob type `application/json` không thuộc danh sách an toàn CORS,
   buộc preflight, preflight chết vì ACAO wildcard + credentials `include`. Trigger cứu bài lúc
   đóng tab thất bại ÂM THẦM. Sửa: `text/plain`. **Phép thử phía server VẪN XANH khi client mang
   bug này** — nên có thêm guard đọc source phía client.

**Bốn bug từ vòng review** (`reviewer` agent), đã sửa hết:

3. **[Cao] Đã nộp ở nơi khác → UI nói dối "Đã lưu".** `sync-answers` trả HTTP **200** +
   `phase: 'submitted'` rồi BỎ snapshot. Client chỉ nhìn `res.ok` nên gọi `markSynced`, tắt cờ
   dirty, hiện "Đã lưu HH:MM" — mất bài âm thầm. Sửa: `AttemptFinalizedError` +
   `SyncStatus: 'submitted'`, nhánh lỗi không gọi `markSynced`, và dừng hẳn nhịp 120s ở trạng thái
   cuối. Chưa với tới được hôm nay (chưa có đường nào đặt `status = submitted`) nhưng hợp đồng
   client/server đang được viết ngay lúc này — rẻ hơn là vá lại ở phase 06.
4. **[TB] `window.localStorage` chưa bọc try/catch** — chính accessor ném `SecurityError` khi cookie
   bị chặn bằng policy, và `src/` không có ErrorBoundary → trang trắng thay vì degrade sang RAM+30s.
5. **[TB] Part 1 mất nút D** — Part 1 có 4 đáp án nhưng cả 4 option đều NULL trên đề thật
   (importer cố ý không bắt buộc với part < 3). Còn ngủ tới phase 07.
6. **[TB] `doSubmit` không chống tái nhập** — đồng hồ hết giờ gọi `doSubmit()` trực tiếp, bỏ qua
   nút `disabled`. Sửa bằng `useRef`. Vô hại hôm nay, thành thật khi phase 06 có `submit-attempt`.

Hai nhận xét mức thấp về comment sai sự thật (`isDirty()` không thật sự chặn beacon thứ hai;
trạng thái `invalid` không thật sự dừng thử lại) cũng đã sửa — comment giờ khớp code, và cả hai
điều nó hứa giờ đúng.

## Success Criteria

Đã kiểm hết. Đề dùng để kiểm là fixture seed 3 câu Part 5 (đề thật chưa nhập — xem HANDOFF §5),
nên "100 câu" được kiểm ở mức cơ chế chứ không phải khối lượng.

- [x] F5 nhiều lần → không mất đáp án nào — *browser thật, `drive-exam.mjs`*
- [x] Kill tab (không cho `beforeunload` chạy), mở lại trên **máy khác** → còn bài tới snapshot gần
      nhất — *kiểm bằng localStorage rỗng + đọc lại từ server*
- [x] Ngắt mạng, chọn tiếp, nối lại → snapshot kế tiếp đẩy bù đủ — *`drive-offline.mjs`, chặn
      request ở tầng browser*
- [x] Gửi cùng payload 2 lần → DB không đổi ở lần 2 — *`verify:sync-answers`*
- [x] Gửi `answered_at` giả (lùi 1 tiếng) → DB lưu `server_synced_at = now` — *`verify:sync-answers`*

**Script browser sống trong scratchpad, KHÔNG trong repo** — chúng cần `puppeteer-core` + Chrome
của máy, và thêm dependency đó vào `package.json` chỉ để chạy tay là không đáng. Cách dựng lại:
HANDOFF §6 dòng cuối. Phần hồi quy đã được chốt lại bằng guard đọc source trong
`verify:sync-answers-guards` cho hai bug dễ tái phát nhất.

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
