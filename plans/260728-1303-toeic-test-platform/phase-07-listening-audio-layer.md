# Phase 07 — Audio layer Listening (Part 1–4)

## Context Links
- [plan.md](plan.md) · [Phase 06](phase-06-submit-grading-and-cron.md)
- [CLAUDE.md §6 — Audio](../../CLAUDE.md)

## Overview
- **Priority:** Trung bình — nằm SAU mốc ship
- **Status:** 🟢 xong (2026-07-31) — `verify:all` 21 suite · 473 PASS · 0 FAIL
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

- [x] Cột duration — đã có từ phase 03 (`exam_audio_parts.duration_seconds`)
- [x] `audio-part-map.ts` có unit test cả biên
- [x] `start-listening` không reset khi gọi lại
- [x] Phát liền 4 file, không nghỉ
- [x] Preload part kế tiếp trong lúc phát
- [x] Native controls ẩn hoàn toàn, không tua được
- [x] Reload → resume đúng giây
- [x] Stall detector không false-positive lúc swap file
- [x] `report-stall` cap đúng 180s
- [x] Part 2 chỉ 3 options, không hiển thị D
- [x] Hết giờ Listening → tự sang Reading, không quay lại

## Đã làm — lệch khỏi bản thiết kế

1. **Phần Nghe dài theo BĂNG, không theo `duration_listening`.** Bản thiết kế neo deadline
   vào 2700s. TOEIC thì phần Nghe hết khi băng hết — 45 phút là ĐỘ DÀI BĂNG, không phải
   khoảng thời gian được cấp. Neo vào con số cấu hình tạo khoảng chết (băng hết ở 2650 nhưng
   giữ học sinh tới 2700). Với đề test băng 30s thì khoảng chết là 44 phút và màn hình kẹt
   vĩnh viễn — đó là cách lỗi bị phát hiện. `effectiveListeningSeconds` = `min(cấu hình, băng)`;
   `min` giữ 2700 làm trần cứng để file lỗi metadata không giam được học sinh.
2. **`start-attempt` KHÔNG còn đóng dấu `listening_started_at`.** Đồng hồ chạy khi bấm
   "Bắt đầu" (`start-listening`), không khi mở link — bằng không học sinh mạng yếu chờ
   preload 60s là mất 60s, mà stall credit không bù được vì audio chưa từng chạy.
3. **Lọc nội dung theo phase** (`_shared/exam-sections.ts`) — quyết định H1. Đang nghe thì
   KHÔNG gửi Part 5–7; chưa bấm Bắt đầu thì không gửi câu nào (đồng hồ chưa chạy nên đọc
   trước là đọc vô thời hạn). Đánh đổi: client phải fetch lại ở biên chuyển section.
4. **`listeningOffsetSeconds` TRỪ `stall_credit_seconds`** — finding M2 của bản review
   phase 01–05. Audio đứng thì wall-clock vẫn chạy, nên `đã nghe = đã trôi − đã đứng`.
   Không trừ thì reload sau một lần nghẽn 60s seek VƯỢT 60 giây chưa từng nghe.
5. **Tách `_shared/attempt-lookup.ts` + `session-payload.ts`** — năm function dùng cùng chuỗi
   token→attempt→state và cùng cách dựng payload.
6. **`add_stall_credit` là SQL function**, không phải read-modify-write ở Edge Function: hai
   báo cáo stall gối nhau sẽ mất bản cập nhật (cùng đọc 40, cùng ghi 70 thay vì 100).
7. **Chuyển section HỎI LẠI tới khi server đồng ý**, không phải gọi một lần. Xem bug #2 dưới.
8. `use-audio-preload.ts` tách riêng; `listening-header.tsx` riêng (không có nút nộp bài).

## Bug đã bắt được — cả hai chỉ browser thật mới thấy

1. **Màn hình kẹt "Đang chuyển sang phần Đọc…" vì deadline neo sai** (đã mô tả ở mục 1).
2. **Kẹt vĩnh viễn do chuyển section là one-shot.** Đồng hồ client về 00:00 sớm hơn deadline
   server vài trăm ms (lệch giờ máy + độ trễ mạng + làm tròn xuống giây), nên `start-attempt`
   vẫn trả `listening` — và cờ one-shot đã bật thì không còn ai hỏi lại. Sửa: hỏi lại mỗi 2s;
   component tự unmount khi cha nhận `phase: reading` nên vòng lặp tự dừng.

Suite cũng tự bắt 3 assertion lỗi thời của chính tôi (hardcode 2700s ở 3 chỗ) sau khi đổi
deadline sang độ dài băng — đúng việc chúng tồn tại để làm.

## Success Criteria

Kiểm bằng đề fixture 4 part (8/6/10/6s) + Chrome thật.

- [x] Reload giữa Part 3 → resume đúng Part 3, vị trí tiến theo wall-clock (lệch 2.8s ≈ thời
      gian reload), KHÔNG về Part 1 — *browser*
- [x] `audio.currentTime = 0` qua DevTools → bị kéo về vị trí server tính — *browser*
- [x] `stall_credit` tăng đúng số giây báo, deadline lùi tương ứng — *`verify:report-stall`*
- [x] Báo 9999s / cộng dồn 5×50s → dừng ở đúng 180 — *`verify:report-stall`*
- [x] Bấm Bắt đầu 2 lần → `listening_started_at` không đổi — *`verify:listening-payload`*
- [x] Phát liền 4 file, preload part sau trong lúc phát part trước — *browser*
- [x] Hết băng → tự sang phần Đọc, audio dừng, xuất hiện câu Reading — *browser*
- [x] Đang nghe KHÔNG lộ Part 5–7; chưa bấm Bắt đầu không lộ câu nào — *browser +
      `verify:listening-payload`*
- [x] Deadline TS ↔ SQL khớp cả nhánh "dài theo băng" — *`verify:deadline-parity`*

**Chưa kiểm được:** chuyển tab trên iOS Safari thật (cần thiết bị). Cơ chế neo wall-clock đã
được kiểm qua đường reload, là cùng một đường code.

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
