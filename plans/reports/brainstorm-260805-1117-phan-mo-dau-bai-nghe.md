# Phần mở đầu bài nghe — mini plan

Ngày: 2026-08-05 · Trạng thái: đã chốt, đang làm

## Ý tưởng

Trước khi đồng hồ Nghe chạy, học sinh đi qua hai bước:

```
Màn hình chờ ──[Bắt đầu]──▶ đoạn CHỈNH ÂM LƯỢNG (nghe lại thoải mái)
                                  │
                             [Tiếp tục]
                                  ▼
                            đoạn DIRECTIONS (phát một lượt)
                                  │
                          [Bắt đầu làm bài]  ← start-listening đóng dấu Ở ĐÂY
                                  ▼
                            câu 1 · đồng hồ chạy
```

## Vì sao rẻ — mốc đồng hồ không dời

`listening_started_at` chỉ đóng dấu ở `start-listening`, tức nút CUỐI. Toàn bộ phần mở
đầu nằm trước mốc đó.

| Thứ | Ảnh hưởng |
|---|---|
| `listening-timeline.ts` (nối 54 đoạn) | Không đụng — mở đầu ngoài timeline |
| `effectiveListeningSeconds`, deadline, clamp | Không đụng |
| `grade_attempt`, cron, `stall_credit` | Không đụng |
| Resume sau F5 giữa phần mở đầu | Tự đúng: `listening_started_at` còn NULL → về màn hình đầu, không mất giây nào |
| Schema / migration | **KHÔNG CÓ** |

**Hệ quả phụ có lợi:** học sinh nghe phần mở đầu TRONG LÚC đoạn Part 1 preload. Nút
"Bắt đầu" không còn phải chờ tải xong — chỉ nút cuối mới cần.

**Không cần `duration`:** mở đầu chỉ phát rồi đợi `ended`, không có phép toán timeline
nào. Nên không đo, không lưu ở đâu cả.

## Quyết định đã chốt

| Việc | Chốt | Lý do |
|---|---|---|
| Phạm vi | Dùng chung MỌI đề | GV không đổi hai file này mấy |
| Chỗ đặt | Bucket, path cố định `_intro/volume.mp3` + `_intro/directions.mp3` | Không DB, không migration. Đưa vào Git thì đoạn directions (giọng đọc trong đĩa ETS) vi phạm NEVER #6 — history không xoá được, bucket thì dọn được |
| Thiếu file | Bỏ qua bước đó, vào thẳng câu 1 | `signMediaPaths` đã bỏ qua path không tồn tại (không ném) → đề cũ chạy nguyên |
| Nghe lại | Âm lượng: thoải mái · directions: một lượt | Chỉnh âm lượng mà nghe một lần thì không kịp chỉnh |
| Nạp file | CLI `npm run upload:intro` | Một lần dùng mãi; cùng họ với `seed:scores`, `cut:audio` |

## Việc phải làm

1. `_shared/signed-urls.ts` — hằng số `INTRO_PATHS`
2. `_shared/session-payload.ts` — ký thêm 2 path, trả `intro: { volumePath, directionsPath }` (mỗi cái nullable)
3. `exam-types.ts` — type `intro`
4. `listening-start-screen.tsx` — ba bước thay một; nút "Bắt đầu" không chờ preload nữa
5. `listening-exam.tsx` — nối bước
6. `scripts/upload-intro-audio.ts` + `npm run upload:intro`
7. `verify:listening-payload` — thêm phép thử: có/không có file, và payload không lộ gì thêm

## Rủi ro

| Rủi ro | Giảm thiểu |
|---|---|
| Directions không tải được → học sinh KẸT, không vào thi được | Nút "Bắt đầu làm bài" luôn bấm được, không chờ `ended`. Audio hỏng thì vẫn đi tiếp |
| Học sinh bấm nhanh qua directions | Chấp nhận — đồng hồ chưa chạy, không ai mất gì. Ép nghe thì đúng lúc audio lỗi là kẹt cả buổi thi |
| Ai đó tưởng mở đầu nằm trong 45 phút | Comment tại chỗ + phép thử `listening_started_at` chỉ đóng dấu ở nút cuối |

## Câu chưa giải quyết

- Đề Reading-only: màn hình mở đầu KHÔNG hiện (không có phần Nghe). Giữ nguyên hành vi cũ.
- Hai file thật chưa có — GV phải thu/cắt rồi `npm run upload:intro`.
