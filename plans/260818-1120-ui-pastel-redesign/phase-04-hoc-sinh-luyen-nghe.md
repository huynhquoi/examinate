# Phase 04 — HS: luyện nghe điền từ `/dictation`

## Context Links

- [plan.md](plan.md) · [phase 01](phase-01-design-tokens-va-co-lap-exam.md) · **`design-usage.md`**
- [CLAUDE.md](../../CLAUDE.md) §8 (`/dictation` nới §8 **cho `transcript`**, không phải NEVER #1),
  §6 (không tua, ẩn native controls), §9 (cảnh báo `practice_enabled` lộ transcript)
- [plan shell gốc + luyện nghe](../260817-2202-shell-goc-va-luyen-nghe-duc-lo/plan.md)
- ⚠️ `supabase/functions/_shared/dictation-payload.ts` — đọc comment đầu file **nếu** thấy muốn đụng backend. Phase này KHÔNG đụng.

## Overview

- **Priority:** P2 · **Status:** ⚪ chưa · **Effort:** S (~2h) — 5 file

Redesign chọn đề → chọn đoạn → nghe và điền từ. Toàn Listening (Part 1–4) → **ngữ cảnh xanh thuần**,
không có nhánh hồng.

## Key Insights

1. **Đây là màn có ràng buộc hiển thị chặt nhất khu học sinh.** `cloze-transcript.tsx` render
   transcript đục lỗ — đúng/sai từng từ. Nó đang dùng 5 class palette hardcode (`emerald`/`amber`).
   Chúng **không** thuộc vùng đóng băng (không nằm trong đóng bao `/t/:token`) → được chuyển sang
   token `--success-soft` / `--destructive`. Đây là file duy nhất trong khu học sinh thực sự phải
   dọn màu hardcode.
2. **Toàn bộ `/dictation` là Part 1–4.** Không cần badge phân biệt Listening/Reading — dùng xanh
   thuần cho mọi thứ. Đưa hồng vào đây là làm màu mất nghĩa.
3. **`dictation-exam-picker.tsx` trùng lưới với `practice-hub-view.tsx` (phase 03).** Không trích
   component chung — xem phase 03 Key Insight 4. Áp cùng công thức `design-usage.md`.
4. **Không file nào của phase này nằm trong vùng đóng băng.** Phase nhẹ nhất về rủi ro lây chéo.
5. **Trạng thái "GV tắt `practice_enabled` giữa chừng"** phải hiện **tại chỗ**, không đá về `/`
   (CLAUDE.md §10 bước 12). Redesign phải giữ nguyên vị trí hiển thị đó — đây là hành vi, không
   phải trang trí.

## Requirements

**Functional:** lưới chọn đề dạng Card (khớp phase 03); danh sách đoạn dạng list Card có badge part;
khung phát gọn; transcript đục lỗ dùng token đúng/sai; thông báo lỗi tại chỗ.
**Non-functional:** không đổi props/state; không thêm `controls`; không đụng `dictation-start` hay
`blank-transcript.ts`.

## Architecture

```
routes/dictation.tsx  (điều phối: loading | lỗi tại chỗ | picker | groups | luyện)
  ├── dictation-exam-picker     lưới đề (Card) — khớp practice-hub-view
  ├── dictation-group-picker    danh sách đoạn + badge Part N (xanh)
  └── dictation-player  ──►  cloze-transcript   (ô điền + chấm từng từ)
```

Không file nào ❄️. Không component nào dùng chung với `/t/:token`.

## Related Code Files

**Sửa (5, sở hữu độc quyền):**
`src/routes/dictation.tsx` (119) · `src/features/dictation/components/{dictation-exam-picker,
dictation-group-picker, dictation-player, cloze-transcript}.tsx`

**Tạo / Xoá:** không có.

## Implementation Steps

1. `dictation-exam-picker.tsx` — lưới Card, icon `Headphones` size-6, trạng thái rỗng có icon `Inbox`.
   **Đối chiếu bằng mắt với `practice-hub-view` của phase 03 sau khi cả hai xong.**
2. `dictation-group-picker.tsx` — mỗi đoạn một hàng Card, `Badge` "Part N" bộ `primary-soft`,
   trạng thái đã luyện dùng icon `Check` + `--success-soft-foreground`.
3. `dictation-player.tsx` — khung phát viền mảnh; **kiểm `<audio>` không có `controls`** (§6);
   nút phát/lại dùng `Button` + icon `Play`/`RotateCcw`.
4. `cloze-transcript.tsx` — **dọn 5 class hardcode**: đúng → `bg-success-soft
   border-success-soft-border text-success-soft-foreground`; sai → bộ `destructive`; chưa chấm →
   `border-border`. Ô nhập dùng `Input` cỡ nhỏ hoặc `<input>` giữ nguyên nếu `Input` phá layout
   inline (transcript là dòng chảy — **ưu tiên giữ layout inline hơn dùng primitive**).
5. `dictation.tsx` — nhịp `max-w`/padding; thông báo "GV đã tắt luyện tập" thành Card cảnh báo
   **tại chỗ**, giữ nguyên vị trí render hiện tại.
6. `npm run typecheck && lint && build`; `npm run verify:dictation-blanks && verify:dictation-fn`.
7. Chạy mắt: một đoạn Part 3, gồm ca chấm đúng, chấm sai, và ca GV tắt `practice_enabled` giữa chừng.

## Todo List

- [ ] exam-picker — lưới Card khớp phase 03
- [ ] group-picker — hàng Card + Badge Part
- [ ] player — khung phát, kiểm `controls` vắng mặt
- [ ] cloze-transcript — dọn 5 class hardcode sang token, giữ layout inline
- [ ] dictation.tsx — nhịp + thông báo tại chỗ
- [ ] typecheck/lint/build + `verify:dictation-*`
- [ ] Chạy mắt 3 ca (đúng / sai / tắt giữa chừng)

## Success Criteria

- `grep -rE "(bg|text|border)-(emerald|amber|green|red)-[0-9]" src/features/dictation/` → **rỗng**.
- `grep -rn "controls" src/features/dictation/` → không có trên `<audio>`.
- `git status` chỉ báo đúng 5 file trên.
- Lưới chọn đề của `/dictation` và `/practice` trông giống nhau khi đặt cạnh.
- Tắt `practice_enabled` giữa lúc đang xem → thông báo **tại chỗ**, KHÔNG bị đá về `/`.

## Risk Assessment

| Rủi ro | KN | TĐ | Đối sách |
|---|---|---|---|
| Thay `<input>` inline của cloze bằng `Input` primitive (h-9, px-3) → transcript vỡ dòng | **Cao** | Trung bình | Bước 4 nói rõ: ưu tiên layout inline hơn primitive |
| Đổi cấu trúc render thông báo lỗi → bị đá về `/` (hồi quy hành vi đã sửa ở plan 260817) | Trung bình | Cao | Giữ nguyên vị trí render; ca thứ 3 trong chạy mắt |
| Đưa màu hồng vào đây "cho cân" | Trung bình | Thấp | Key Insight 2 |

## Security Considerations

- **`/dictation` lộ `transcript` NGAY LÚC MỞ — đó là thiết kế, không phải lỗ** (§8). Phase này
  không được nới thêm gì: không hiện `correct_answer`, không hiện `explanation`, không hiện câu hỏi.
- `dictation-start` **cố ý không gọi** `assertNoSecretsInPayload`. Không đụng backend ở phase này;
  nếu thấy muốn "thêm lưới an toàn cho đủ bộ" → đọc comment đầu `_shared/dictation-payload.ts` trước.
- Không thêm liệt kê đề ngoài tập `practice_enabled = true` đã có (NEVER #8, §2.8).

## Next Steps

Nạp kết quả vào phase 07.
