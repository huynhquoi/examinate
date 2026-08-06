# Phase 04 — Client HS: luyện part Nghe (1–4) + full test

**Ưu tiên:** Trung · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 03

Mở nốt bốn nút Nghe và nút "Full test" trên hub đã có. **Không thêm Edge Function, không thêm bảng, không thêm cột** — cùng hợp đồng phase 02.

## Context

- [plan.md](plan.md) · [phase 03](phase-03-client-hub-and-reading-practice.md) (hub, máy trạng thái, `practice-api`)
- Dùng lại NGUYÊN VẸN: `src/features/exam/audio/use-sequential-audio.ts` · `audio/listening-timeline.ts` · `audio/use-audio-preload.ts` · `src/features/exam/components/listening-header.tsx` (nếu props khớp) · `components/question-group.tsx`
- **KHÔNG** dùng: `audio/use-stall-detector.ts` · `use-exam-timer.ts` · `listening-gate.tsx` · `listening-intro.tsx` — xem Key Insights
- Mẫu điều phối: `src/features/exam/listening-exam.tsx` (246 dòng — đọc để bắt cách ghép hook, **không** copy vào)

## Key Insights

**`useSequentialAudio(segments, offsetAt)` dùng lại được KHÔNG SỬA MỘT DÒNG — và cái seam là `offsetAt`.**
Hook đó neo vị trí audio vào một hàm trả offset, cố ý không neo vào `currentTime` tích luỹ. Bài thi thật truyền một hàm đọc giờ **server**; luyện tập truyền `() => (Date.now() - startedAtMs) / 1000`. Cùng hook, cùng hành vi liền mạch, cùng chống-tua — chỉ khác nguồn của con số. Đây là lợi tức của một thiết kế cũ, không phải may mắn: nếu hook nhận một `number` thay vì một hàm thì phase này phải viết lại player.

**`startedAtMs` đóng dấu lúc bấm "Bắt đầu", KHÔNG lúc mount.**
Đúng cái bẫy `start-attempt` đã tránh khi không đóng dấu `listening_started_at` lúc mở link: preload đoạn đầu mất vài giây tới vài chục giây trên mạng nhà, và nếu mốc đã chạy từ mount thì audio khởi động ở giữa đoạn — nghe như hỏng. Nút Bắt đầu vừa là user gesture cho autoplay policy, vừa là mốc thời gian. Một nút, hai việc, cùng lý do.

**KHÔNG `useStallDetector`, KHÔNG `report-stall`.**
Stall credit tồn tại vì audio bài thi thật neo vào wall-clock **server** và học sinh mất giờ oan là mất điểm. Ở luyện tập mốc là đồng hồ chính máy em ấy và không có điểm vào sổ — bù giờ là bù cho một thứ không mất gì. Gọi `report-stall` từ đây còn tệ hơn: nó ghi vào `exam_attempts.stall_credit_seconds`, tức là trục thiết kế bị phá.

**KHÔNG `useExamTimer`.** Hook đó đọc `timing.serverNow` + `listeningDeadline` — hai field payload luyện tập cố ý không có (phase 02). Đồng hồ luyện tập là `Date.now()` từ `startedAtMs`, đã có ở phase 03.

**KHÔNG tua, KHÔNG tạm dừng trong lúc luyện — và chỗ nghe lại là TRANG XEM LẠI.**
Trực giác nói "luyện tập thì cho tua, để học". Nhưng `practice-submit` đã trả `audio_path` + `transcript` cho từng group (hình dạng nhánh MỞ của `buildResultPayload`), và `ReviewGroupCard` đã bật `controls` ở đó (§6). Nên đường học đúng là: nghe một lượt như thi thật, rồi nghe lại **tuỳ ý, có transcript trước mắt, biết mình sai câu nào**. Tốt hơn về mặt dạy học, và **không một dòng code mới**.

**Full test luyện tập nộp MỘT LẦN, cả 200 câu.**
Không có snapshot giữa chừng, không `sync-answers`, không `server_synced_at`, không clamp. Hệ quả thẳng thắn: bỏ dở giữa phần Đọc là mất cả bài. Đó là quyết định #3, và cái bù duy nhất được cấp là `beforeunload` confirm (đã có ở phase 03).

**Ẩn Part 1–4 khi sang phần Đọc là LUẬT HIỂN THỊ, không phải hàng rào — nói rõ ra.**
Bài thi thật lọc ở **server** (`partsForPhase`): trong lúc nghe, Part 5–7 chưa từng rời khỏi DB. Ở đây `practice-start` đã gửi cả 200 câu trong một payload, nên một em mở DevTools **đọc được Part 5–7 trong lúc phần nghe đang chạy**.

Chấp nhận, vì: không có điểm vào sổ, không có công bằng giữa các em phải giữ, và đường sửa duy nhất là cho server nhớ "đang ở phase nào" của một lượt luyện — tức dựng lại `attempt-state.ts` cho luyện tập, đúng bộ máy quyết định #3 gỡ bỏ. Ghi vào code comment, đừng để phiên sau tưởng là sót.

**Part 3/4 mỗi group 3 câu, và `currentGroupId` là thứ quyết định hiện nhóm nào.**
Luyện Part 3 riêng lẻ = 13 group × 3 câu, phát liền mạch, hiện đúng 3 câu của đoạn đang đọc. Đây là hành vi `useSequentialAudio` đã có sẵn (`currentGroupId`) — không tự dò theo `part`.

**Đề Reading-only không hiện nút Nghe và không hiện Full test.** `practice-hub` đã trả `parts` + `hasListening` (phase 02); dùng nó, đừng suy từ việc `audioSegments` rỗng sau khi đã gọi `practice-start` — lúc đó em ấy đã bấm rồi.

## Requirements

### `src/features/practice/components/practice-listening.tsx`

Luyện MỘT part Nghe (1, 2, 3 hoặc 4).

```
màn chờ  → useAudioPreload(đoạn đầu) → nút "Bắt đầu" (disabled tới khi ready)
bấm      → startedAtMs = Date.now(); useSequentialAudio.start()
đang phát→ hiện nhóm câu của `currentGroupId`; native controls ẨN HẲN
finished → tự chuyển sang màn "Nộp bài" (không tự nộp — em ấy còn đang chọn đáp án
           câu cuối lúc băng vừa hết)
```

`offsetAt = () => (Date.now() - startedAtMs) / 1000`.

`self_timer_seconds` **KHÔNG áp dụng cho part Nghe** — độ dài băng đã là giới hạn. `part-picker.tsx` (phase 03) không hiện ô chọn giờ khi part ∈ 1–4.

### `src/features/practice/components/practice-full-test.tsx`

```
phase 'listening' → như practice-listening nhưng segments = TẤT CẢ (54 đoạn),
                    hiện nhóm câu theo currentGroupId, ẩn Part 5–7
     finished (hoặc quá 45') → phase 'reading'
phase 'reading'   → ẩn Part 1–4, hiện Part 5–7, đồng hồ 75' đếm từ lúc vào phase này
     hết giờ      → tự nộp (clamp-không-reject, §7)
nộp               → practiceSubmit(token, attemptId, TẤT CẢ 200 đáp án)
```

Đồng hồ Đọc neo vào `readingStartedAtMs` đóng dấu lúc chuyển phase, cùng khuôn `startedAtMs`.

`duration_listening` / `duration_reading` lấy từ `session.exam` (payload đã có) — **không** hằng số hoá 2700/4500 ở client. Đề nào GV đặt khác thì luyện tập theo đúng đề đó.

### Sửa `practice-hub-view.tsx` + `part-picker.tsx`

- Bỏ `disabled` + nhãn "sắp có" trên Part 1–4 và Full test
- Nút Nghe chỉ hiện với part CÓ trong `parts` **và** khi `hasListening`
- Nút "Full test" chỉ hiện khi đề có đủ cả Nghe và Đọc; đề Reading-only thì không (nó sẽ giống hệt "luyện cả ba part Đọc" nhưng gắn nhãn sai)
- `part-picker`: ô chọn giờ chỉ hiện với part 5/6/7

### Sửa `routes/practice.tsx`

Nhánh `doing` rẽ ba: `PracticeSession` (Đọc) · `PracticeListening` (Nghe) · `PracticeFullTest`. Route vẫn dưới 200 dòng — rẽ nhánh, không nhồi logic.

## Related Code Files

**Tạo:**
- `src/features/practice/components/practice-listening.tsx`
- `src/features/practice/components/practice-full-test.tsx`

**Sửa:**
- `src/features/practice/components/practice-hub-view.tsx` — mở nút Nghe + Full test
- `src/features/practice/components/part-picker.tsx` — ẩn ô giờ với part Nghe
- `src/routes/practice.tsx` — rẽ ba nhánh `doing`

**KHÔNG sửa:** `use-sequential-audio.ts`, `listening-timeline.ts`, `use-audio-preload.ts`. Nếu thấy cần sửa một trong ba file đó thì seam đang bị dùng sai — dừng lại và đọc lại Key Insights đầu tiên.

## Implementation Steps

1. `practice-listening.tsx` — preload → nút Bắt đầu (đóng dấu `startedAtMs`) → `useSequentialAudio` → hiện nhóm theo `currentGroupId`
2. Xác nhận `offsetAt` client cho ra vị trí đúng: bấm Bắt đầu, đợi 20s, đoạn đang phát phải khớp `positionAt(segments, 20)`
3. `practice-full-test.tsx` — hai phase, hai mốc thời gian, nộp một lần
4. Mở nút trên hub + ẩn ô giờ với part Nghe
5. Rẽ ba nhánh trong `routes/practice.tsx`
6. `npm run typecheck && npm run lint && npm run verify:listening-timeline && npm run verify:student-bundle`

Bước 6 chạy `verify:listening-timeline` **có chủ đích**: phase này dùng lại đúng module đó và nó phải còn xanh nguyên.

## Todo List

- [ ] `practice-listening.tsx` — preload, nút Bắt đầu, `useSequentialAudio` không sửa
- [ ] `startedAtMs` đóng dấu lúc BẤM, không lúc mount
- [ ] Native controls ẩn hẳn trong lúc luyện; không tua, không pause
- [ ] `finished` → màn Nộp, KHÔNG tự nộp ngay
- [ ] KHÔNG `useStallDetector`, KHÔNG `report-stall`, KHÔNG `useExamTimer`
- [ ] `practice-full-test.tsx` — phase Nghe → phase Đọc, ẩn part của phase kia
- [ ] Comment nói rõ: ẩn part là luật HIỂN THỊ, cả 200 câu đã ở client
- [ ] Đồng hồ Đọc 75' từ `readingStartedAtMs`; hết giờ tự nộp
- [ ] `duration_*` lấy từ payload, không hằng số hoá ở client
- [ ] Hub: mở nút Nghe + Full test theo `parts` / `hasListening`
- [ ] `part-picker`: không hiện ô giờ với part 1–4
- [ ] `routes/practice.tsx` rẽ ba nhánh, vẫn dưới 200 dòng
- [ ] typecheck + lint + `verify:listening-timeline` + `verify:student-bundle`

## Success Criteria

- [ ] Luyện Part 2 → 25 đoạn phát liền mạch, mỗi lúc hiện **đúng 1 câu**
- [ ] Luyện Part 3 → 13 đoạn, mỗi lúc hiện **đúng 3 câu** của đoạn đang đọc
- [ ] Luyện Part 1 → thấy **ảnh** của group đang phát
- [ ] Không có cách nào tua / pause trong lúc luyện (kiểm cả DOM: không `controls`)
- [ ] Băng hết → sang màn Nộp, đáp án đã chọn còn nguyên
- [ ] Nộp → thấy đáp án + **transcript** + `<audio controls>` nghe lại được từng đoạn
- [ ] Full test: phần Nghe hiện Part 1–4; sang phần Đọc thì Part 1–4 **biến khỏi UI**
- [ ] Full test: nộp một lần → `rawTotal = 200`, có `total` quy đổi (đề đủ audio)
- [ ] Full test trên đề Reading-only → **nút không hiện**
- [ ] Đề Reading-only → không có nút Nghe nào
- [ ] Bấm Bắt đầu trên mạng chậm (throttle 3G) → audio khởi động ở **giây 0**, không giữa đoạn
- [ ] Reload giữa phần Nghe → confirm, rồi về hub (đã chấp nhận mất bài)
- [ ] `verify:listening-timeline` xanh (không hồi quy)
- [ ] `grep -rn "report-stall\|useStallDetector\|useExamTimer" src/features/practice/` → rỗng

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Sửa `use-sequential-audio.ts` cho vừa luyện tập → vỡ bài thi thật | Seam là `offsetAt`. File nằm trong danh sách KHÔNG SỬA; `verify:listening-timeline` + `verify:listening-payload` canh |
| `startedAtMs` từ mount → audio vào giữa đoạn trên mạng chậm | Đóng dấu lúc bấm; có phép thử throttle 3G |
| Đọc trước Part 5–7 trong lúc phần Nghe chạy (full test) | **Đã chấp nhận** — không điểm vào sổ, không công bằng phải giữ. Ghi vào comment để không bị tưởng là sót |
| Bỏ dở full test 2 tiếng → mất trắng | Đã chấp nhận (quyết định #3). `beforeunload` confirm |
| Gọi lẫn `report-stall` / `start-listening` | Có grep trong Success Criteria |
| `practice-full-test.tsx` phình quá 200 dòng | Dùng lại `QuestionGroup` + tái dùng thân `practice-listening` cho phase Nghe |

## Security Considerations

- Không function mới, không cột mới → không bề mặt mới cho NEVER #1
- `audio_path` / `transcript` chỉ tới client trong response `practice-submit`, sau khi lượt đã đóng dấu `submitted_at` (phase 02)
- Signed URL vẫn TTL 3 giờ, sinh MỘT lần trong `practice-start` — client giữ trong state, không sinh lại mỗi render (§6)

## Next Steps

Phase 06: E2E cả hai scope + browser thật + docs. Phase 05 (trang GV) độc lập, chỉ cần phase 01.
