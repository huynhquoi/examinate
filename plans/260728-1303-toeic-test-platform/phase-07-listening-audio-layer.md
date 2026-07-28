# Phase 07 — Audio layer Listening (Part 1–4)

## Context Links
- [plan.md](plan.md) · [Phase 06](phase-06-submit-grading-and-cron.md)
- [CLAUDE.md §6 — Audio](../../CLAUDE.md)

## Overview
- **Priority:** Trung bình — nằm SAU mốc ship
- **Status:** ⬜ pending
- **Effort:** L
- Phần phức tạp nhất dự án. Được đẩy xuống sau phase 06 có chủ đích: lúc đó đã có bài thi Reading chạy thật rồi.

## Key Insights

- **Liền mạch 45 phút, một nút Bắt đầu duy nhất.** 4 file Part 1→4 nối tiếp tự động, không nghỉ giữa. Không có nút start riêng cho từng part.
- Nút Bắt đầu chính là user gesture để qua **autoplay policy**. Không được có logic nào gọi `play()` trước khi HS bấm.
- Neo theo **wall-clock server**, không theo playback position. Reload → seek tới `now - listening_started_at`.
- Hệ quả: mạng chập chờn làm HS mất giờ oan → `stall_credit_seconds`, **cap cứng 180s**.
- **Part 1 và Part 2 hầu như không có text.** Part 1 chỉ ảnh, Part 2 chỉ dòng "Mark your answer...". Part 2 chỉ 3 options.
- Chuyển file giữa các part: hai `<audio>` element, preload cái sau trong lúc phát cái trước, `ended` → swap. Khe hở vài ms không quan trọng — băng thi thật cũng có khoảng lặng chỉ dẫn giữa các part.

## Requirements

**Functional**
- Màn hình chờ với nút "Bắt đầu phần Nghe" + cảnh báo không dừng được
- Phát liền mạch Part 1→4
- Preload file part kế tiếp trong lúc phát part hiện tại, có progress
- Ẩn hoàn toàn native controls. Không tua, không pause
- Reload → seek tới offset server tính, không quay lại được
- Phát hiện stall → báo server → cộng `stall_credit_seconds` (cap 180)
- Hết giờ Listening → tự chuyển sang Reading, không quay lại
- Part 1: hiển thị ảnh. Part 2: chỉ hiển thị "Mark your answer on your answer sheet." + 3 options

**Non-functional**
- Preload không chặn UI
- Stall detect không false-positive lúc chuyển file

## Architecture

```
[Nút Bắt đầu]  ← user gesture, bắt buộc cho autoplay
     │
     └─> POST start-listening → server set listening_started_at = now()
             │
             └─> audioA.src = part1  →  play()
                 audioB.preload = part2   (song song)
                     │
                 audioA 'ended' → swap → audioB.play(), audioA.preload = part3
                     ...
                 hết part4 → chuyển section Reading

Reload giữa chừng:
     start-attempt trả audioOffsetSeconds = now - listening_started_at
       → xác định đang ở part nào + offset trong part đó
       → audio.currentTime = offsetTrongPart, play()

Stall:
     audio 'waiting'/'stalled' → bấm giờ → 'playing' → gửi POST report-stall { seconds }
       → server: stall_credit_seconds = LEAST(180, stall_credit_seconds + seconds)
```

## Related Code Files

**Tạo mới**
- `supabase/functions/start-listening/index.ts` — đóng dấu `listening_started_at`
- `supabase/functions/report-stall/index.ts` — cộng credit, cap 180
- `src/features/exam/audio/use-sequential-audio.ts` — chuỗi 4 file, swap element
- `src/features/exam/audio/use-audio-preload.ts`
- `src/features/exam/audio/use-stall-detector.ts`
- `src/features/exam/audio/audio-part-map.ts` — tính part + offset từ tổng offset
- `src/features/exam/components/listening-start-screen.tsx`
- `src/features/exam/components/listening-view.tsx`

**Sửa**
- `src/routes/take-exam.tsx` — thêm nhánh Listening
- `supabase/functions/_shared/attempt-state.ts` — cộng `stall_credit_seconds` vào deadline Listening

Giữ mỗi file dưới 200 dòng.

## Implementation Steps

1. **Lấy `duration` từng file audio lúc import** (phase 03 bổ sung cột `question_groups.audio_duration_seconds`, hoặc bảng riêng `exam_audio_parts`). Không có số này thì không tính được "đang ở part nào" khi resume. **Đây là phụ thuộc ngược về phase 03 — xử lý trước khi bắt đầu phase này.**
2. `audio-part-map.ts` — hàm thuần: `(totalOffset, partDurations[]) → { partIndex, offsetInPart }`. Unit test kỹ, kể cả biên.
3. `start-listening` — chỉ đóng dấu khi `listening_started_at IS NULL`. Gọi lại không reset.
4. `use-sequential-audio.ts` — 2 `<audio>` element, swap on `ended`. `controls={false}`, `controlsList="nodownload"`. Chặn `seeking` bằng cách reset `currentTime` nếu lệch quá 1s so với giá trị mong đợi.
5. `use-audio-preload.ts` — `preload="auto"` + theo dõi `progress` event, tính % qua `buffered`.
6. `use-stall-detector.ts` — nghe `waiting`/`stalled`, bấm giờ tới `playing`. Bỏ qua stall < 1s và stall trong 500ms sau khi swap file (tránh false-positive).
7. `listening-start-screen.tsx` — nút Bắt đầu + progress preload Part 1. **Không cho bấm cho tới khi Part 1 preload xong.**
8. `listening-view.tsx` — Part 1 render ảnh; Part 2 render dòng "Mark your answer on your answer sheet." + 3 options; Part 3/4 render câu hỏi bình thường.
9. Cập nhật `attempt-state.ts`: `listening_deadline` cộng `stall_credit_seconds`.

## Todo List

- [ ] Cột `audio_duration_seconds` (sửa phase 03) — làm trước
- [ ] `audio-part-map.ts` có unit test cả biên
- [ ] `start-listening` không reset khi gọi lại
- [ ] Phát liền 4 file, không nghỉ
- [ ] Preload part kế tiếp trong lúc phát
- [ ] Native controls ẩn hoàn toàn, không tua được
- [ ] Reload → resume đúng giây
- [ ] Stall detector không false-positive lúc swap file
- [ ] `report-stall` cap đúng 180s
- [ ] Part 2 chỉ 3 options, không hiển thị D
- [ ] Hết giờ Listening → tự sang Reading, không quay lại

## Success Criteria

- Reload giữa Part 3 → resume đúng giây (sai lệch < 2s), không quay lại Part 1–2 được
- Mở DevTools thử `audio.currentTime = 0` → bị reset về vị trí đúng
- Ngắt mạng 30s giữa bài, nối lại → `stall_credit_seconds` tăng ~30, deadline lùi tương ứng
- Ngắt mạng 5 phút → `stall_credit_seconds` dừng ở 180, không hơn
- Chuyển tab rồi quay lại (iOS Safari pause audio) → resume đúng vị trí theo wall-clock, không phát lại đoạn đã qua
- Bấm Bắt đầu 2 lần → `listening_started_at` không đổi

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| **Thiếu duration từng file → không resume được** | Bổ sung cột ở phase 03 TRƯỚC khi bắt đầu phase này |
| iOS Safari pause audio khi background tab | Neo wall-clock nên timer không dừng; audio resume đúng chỗ. Khuyến cáo HS dùng máy tính |
| Stall detector false-positive lúc swap file | Bỏ qua stall trong 500ms sau swap |
| Autoplay bị chặn | Nút Bắt đầu là user gesture; không `play()` ở đâu khác |
| HS lạm dụng stall credit bằng cách tự ngắt mạng | Cap 180s. Chấp nhận rủi ro còn lại — lớp đóng 30 em, NEVER #10 nói rõ không đuổi theo anti-cheat |
| Preload 21MB trên mạng yếu → chờ lâu ở màn hình Bắt đầu | Chỉ chờ Part 1 (~3MB), phần còn lại preload nền |

## Security Considerations

- Signed URL đã sinh ở `start-attempt` (phase 04), TTL 3h. Không sinh lại ở đây.
- `report-stall` phải cap server-side, không tin số client gửi. Client gửi 9999 → server vẫn cap 180.
- Không có cơ chế nào chống HS ghi âm lại đề. Theo NEVER #10, không đuổi theo.

## Next Steps
→ [Phase 08 — Trang GV: students + tokens](phase-08-teacher-students-and-tokens.md)
