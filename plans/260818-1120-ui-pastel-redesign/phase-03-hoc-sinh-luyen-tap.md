# Phase 03 — HS: luyện tập `/practice`

## Context Links

- [plan.md](plan.md) · [phase 01](phase-01-design-tokens-va-co-lap-exam.md) · **`design-usage.md`**
- [CLAUDE.md](../../CLAUDE.md) §8 (luyện tập: đáp án hiện NGAY sau khi nộp, **lọc theo scope**),
  §6 (audio luyện tập offset CLIENT), §10 (chế độ luyện tập — **không đụng đường thi thật**)
- [plan chế độ luyện tập](../260805-2037-che-do-luyen-tap/plan.md) — 9 quyết định gốc

## Overview

- **Priority:** P2 · **Status:** ⚪ chưa · **Effort:** L (~4h) — 10 file, nhiều trạng thái nhất khu HS

Redesign hub → chọn part → làm bài → xem lại. Đây là màn hình học sinh dùng **nhiều nhất** ngoài kỳ thi.

## Key Insights

1. **Đây là nơi ngữ cảnh màu có nghĩa thật.** Part 1–4 = Listening → xanh; Part 5–7 = Reading →
   hồng. `practice-exam-detail.tsx` đã chia sẵn hai khối "Nghe"/"Đọc" — chỉ việc gắn màu vào cấu
   trúc đã có, không phải bịa cấu trúc mới.
2. **3 file trong phase này import component thuộc VÙNG ĐÓNG BĂNG:**
   `practice-session.tsx`, `practice-two-phase-session.tsx`, `listening-playback-view.tsx` dùng
   `question-group.tsx`; `practice-review.tsx` dùng `answer-review.tsx`. **Được import, KHÔNG được
   sửa.** Chúng sẽ tự pastel hoá vì phase 01 đổi token — đó là toàn bộ ý đồ. Muốn đổi look ô câu
   hỏi trong luyện tập → dừng, ghi vào phase 07.
3. **Hệ quả phải chấp nhận:** ô đúng/sai ở `practice-review` giữ `emerald-*` cũ (từ
   `review-question-card.tsx` đóng băng), trong khi badge kết quả mới của phase này dùng
   `--success-soft`. Hai sắc xanh lá cạnh nhau. Chấp nhận — đổi được nó nghĩa là phá băng
   `/t/:token`. Ghi vào phase 07 để cân nhắc lần sau.
4. **`practice-hub-view.tsx` và `dictation-exam-picker.tsx` (phase 04) trùng lưới chọn đề gần như
   từng dòng.** CỐ Ý KHÔNG trích ra component chung: file chung đó sẽ do hai phase song song cùng
   sở hữu — đúng thứ quy tắc sở hữu file cấm. Hai phase áp cùng công thức trong `design-usage.md`
   để ra kết quả giống nhau. Việc gộp để lại phase 07 §Next Steps.
5. **`practice-listening.tsx` dùng `useSequentialAudio` chung với bài thi thật.** Không đụng file
   hook. Và **không thêm `controls` vào `<audio>`** — CLAUDE.md §6; luyện tập cũng không có lý do
   để tua.

## Requirements

**Functional:** hub → lưới đề dạng Card có icon + badge số lượt; màn chọn part → chip part gắn màu
theo Listening/Reading; màn làm bài → thanh tiến độ + đồng hồ tự đặt rõ ràng; màn xem lại → badge
điểm dùng `--success-soft`/`--destructive`.
**Non-functional:** không đổi props/state/handler; không đổi `useSequentialAudio`; không thêm
`controls`; không đưa TanStack Query vào (§7 — subtree này nằm ngoài `/teacher`).

## Architecture

```
routes/practice.tsx  (điều phối màn: hub | detail | doing | review)
  ├── practice-hub-view          lưới đề (Card)
  ├── practice-exam-detail       ├── part-picker         (Card + chip màu)
  │                              └── [Cả đề] → two-phase
  ├── practice-doing-view ──┬── practice-session          → question-group  ❄️ ĐÓNG BĂNG
  │                         ├── practice-two-phase-session → question-group ❄️
  │                         └── practice-listening ──► listening-playback-view → question-group ❄️
  └── practice-review ──────────► answer-review                              ❄️ ĐÓNG BĂNG
```

❄️ = trong đóng bao `/t/:token`. Import được, sửa thì hỏng.

## Related Code Files

**Sửa (10, sở hữu độc quyền):**
`src/routes/practice.tsx` · `src/features/practice/components/{practice-hub-view, practice-exam-detail,
part-picker, practice-doing-view, practice-session, practice-two-phase-session, practice-listening,
listening-playback-view, practice-review}.tsx`

**KHÔNG sửa (đóng băng, chỉ import):** `features/exam/components/question-group.tsx` ·
`features/result/components/answer-review.tsx` · và mọi file khác trong danh sách 8 file ở phase 01.

**KHÔNG sửa (thuộc phase 02):** `identify-form.tsx`, `require-identity.tsx`.

## Implementation Steps

1. `practice-hub-view.tsx` — ô đề thành `Card` bấm được: icon `FileText` size-6, tiêu đề, badge
   "Đã luyện N lượt". Hover đổi `border-primary-soft-border`, **không** đổi nền đặc. Trạng thái rỗng
   → Card + icon `Inbox`.
2. `practice-exam-detail.tsx` — hai section "Nghe"/"Đọc" có tiêu đề kèm icon (`Headphones` / `BookOpen`);
   chip part Listening dùng bộ `primary-soft`, Reading dùng bộ `accent-pink-soft`; nút "Cả đề" giữ
   `variant="outline"` nhưng theo token mới (bỏ `border-primary text-primary hover:bg-primary/10`
   viết tay → dùng variant).
3. `part-picker.tsx` — `Card`; chip "Đặt giờ tự nộp" thành nhóm nút chọn có trạng thái rõ; khối lỗi
   thống nhất công thức destructive của `design-usage.md`.
4. `practice-doing-view.tsx` — thanh trên cùng: tiến độ + giờ còn lại, dùng `Badge` cho part đang
   luyện (màu theo ngữ cảnh).
5. `practice-session.tsx` / `practice-two-phase-session.tsx` — chỉ khung ngoài + thanh điều hướng
   + nút nộp. **Không chạm cách render câu hỏi** (đó là `question-group`).
6. `practice-listening.tsx` / `listening-playback-view.tsx` — khung phát + chỉ báo đoạn.
   **Kiểm lại `<audio>` không có thuộc tính `controls`.**
7. `practice-review.tsx` — khối điểm dạng Card, badge `--success-soft` / `--destructive`.
8. `practice.tsx` — nhịp padding/`max-w` thống nhất, khung loading/lỗi.
9. `npm run typecheck && lint && build`; `npm run verify:practice-flow && verify:practice-scope`.
10. Chạy mắt đủ 4 màn + một lượt Part 5 và một lượt full test.

## Todo List

- [ ] hub — lưới Card + trạng thái rỗng
- [ ] exam-detail — section Nghe/Đọc, chip màu ngữ cảnh
- [ ] part-picker — Card + nhóm chọn giờ
- [ ] doing-view — thanh tiến độ + badge part
- [ ] session + two-phase-session — khung ngoài (KHÔNG chạm question-group)
- [ ] practice-listening + listening-playback-view — kiểm `controls` vắng mặt
- [ ] practice-review — khối điểm
- [ ] practice.tsx — nhịp + loading/lỗi
- [ ] typecheck/lint/build + `verify:practice-flow` + `verify:practice-scope`
- [ ] Chạy mắt Part 5 và full test

## Success Criteria

- `git status` chỉ báo đúng 10 file trên.
- `grep -rn "controls" src/features/practice/` → không có `controls` trên `<audio>` (CLAUDE.md §6).
- Luyện Part 5 vẫn nhận **đúng 30 câu**; nộp xong vẫn hiện đáp án ngay (`verify:practice-scope` xanh).
- Không import mới nào từ `@tanstack/react-query` trong subtree này (`verify:student-bundle` xanh).
- Chip Listening xanh, chip Reading hồng — nhất quán với phase 04 và phase 06.

## Risk Assessment

| Rủi ro | KN | TĐ | Đối sách |
|---|---|---|---|
| Sửa `question-group.tsx`/`answer-review.tsx` cho "đẹp hơn" ở luyện tập | **Cao** (cám dỗ tự nhiên) | **Rất cao** — đổi màn thi thật | Ghi ❄️ ngay trong sơ đồ; `verify:exam-theme-isolation` phép kiểm #5 bắt được; phase 07 `git diff --stat` bắt lần nữa |
| Thêm `controls` vào `<audio>` luyện tập rồi thói quen lan sang màn thi | Thấp | Cao (§6) | Grep ở Success Criteria |
| Hai sắc xanh lá cạnh nhau ở màn review | Cao | Thấp | Đã chấp nhận có ý thức (Key Insight 3) |
| Trích component chung với phase 04 → tranh chấp sở hữu file | Trung bình | Trung bình | Cấm rõ ở Key Insight 4; hoãn sang phase 07 |

## Security Considerations

- **NEVER #1 giữ nguyên cho luyện tập.** Phase này thuần trình bày — không thêm field nào vào
  payload, không gọi Edge Function nào, không đọc `correct_answer` sớm hơn hiện tại.
- **Lọc theo scope (§8) là logic server** (`filterToParts`) — không có phần trình bày nào ở đây được
  phép "bù" cho nó. Nếu thấy màn review thiếu dữ liệu, đó là đúng, không phải bug UI.
- Không thêm gợi ý/liệt kê tên học sinh nào vào hub.

## Next Steps

Nạp kết quả vào phase 07. Đề xuất gộp lưới chọn đề với phase 04 → ghi vào phase 07 §Next Steps.
