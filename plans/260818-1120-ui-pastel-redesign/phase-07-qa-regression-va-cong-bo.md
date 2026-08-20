# Phase 07 — QA: chứng minh `/t/:token` không đổi

## Context Links

- [plan.md](plan.md) · [phase 01](phase-01-design-tokens-va-co-lap-exam.md) (danh sách 8 file đóng băng + 5 phép kiểm guard)
- [CLAUDE.md](../../CLAUDE.md) §6 (**ẩn hẳn native controls, không tua, không tạm dừng**), §2 NEVER
- [HANDOFF.md](../260728-1303-toeic-test-platform/HANDOFF.md) §1–2 — port 553xx, restart edge runtime, bẫy 503

## Overview

- **Priority:** P1 — không có phase này thì không ai biết plan đã thành công hay chưa
- **Status:** ⚪ chưa · **Effort:** M (~2h)
- **Phụ thuộc:** 02, 03, 04, 05, 06 — **cả năm**, không rút gọn

Phase này **không sở hữu file nào**. Nó chạy phép đo, và chỉ sửa đúng thứ phép đo bắt được.

## Key Insights

1. **"Nhìn thấy giống" không phải bằng chứng.** Bằng chứng là `git diff --stat` rỗng trên 21 file
   đóng bao `/t/:token`, cộng với giá trị token trong `.theme-exam-neutral` khớp snapshot. Cả hai
   đều máy kiểm được — làm cả hai trước khi mở trình duyệt.
2. **Sự cố tệ nhất mà plan này tạo ra được là học sinh đang thi thật gặp màn hình lạ.** Không phải
   lỗi build — lỗi build thì thấy ngay. Là thứ chỉ lộ khi có token thật, đề thật, audio thật.
3. **Đo bằng token thật, không bằng ảnh chụp cũ.** Ảnh chụp trước phase 01 (nếu có) là tài liệu phụ;
   phép so chuẩn là `git stash` toàn bộ thay đổi → chụp → bỏ stash → chụp → đặt cạnh.
4. **Ba suite dễ đỏ oan nhất:** `verify:client-guards`, `verify:student-bundle`, `verify:no-answer-leak`
   — chúng đọc source/bundle. Nếu đỏ, đọc thông điệp trước khi nghi ngờ chính mình; nhưng **đừng nới
   guard để cho xanh**.

## Requirements

**Functional:** chứng minh `/t/:token` không đổi; quét sạch màu hardcode còn sót ở 59 file redesign;
xác nhận toàn bộ `verify:all` giữ nguyên trạng thái.
**Non-functional:** không viết tính năng mới; không refactor; chỉ sửa lỗi phép đo bắt được.

## Architecture — bốn lớp kiểm, độc lập nhau

```
1. GIT      git diff --stat trên 21 file đóng bao  ────────► phải RỖNG
2. GUARD    npm run verify:exam-theme-isolation    ────────► 5 phép kiểm của phase 01
3. GREP     quét palette hardcode còn sót ở 59 file ───────► chỉ còn ngoại lệ đã ghi
4. MẮT      /t/:token trên trình duyệt thật, bảng đối chiếu ► §Success Criteria
```

Lớp 1–3 chạy được không cần Supabase. Lớp 4 cần stack local (HANDOFF §1).

## Related Code Files

**Đọc, không sửa:** toàn bộ 59 file redesign + 21 file đóng bao.
**Sửa (chỉ khi phép đo bắt lỗi):** file gây lỗi — và **chỉ đúng dòng gây lỗi**.
**Tạo:** không có. (`design-usage.md` đã có từ phase 01.)

## Implementation Steps

1. `git diff --stat $BASE -- <21 file đóng bao>` → phải rỗng. Có gì hiện ra: revert đúng file đó,
   rồi tìm phase nào sinh ra nó và ghi lại nguyên nhân.
2. `npm run verify:exam-theme-isolation` — phải xanh cả 5 phép.
3. Quét màu sót:
   `grep -rE "(bg|text|border|ring|fill|stroke)-(slate|gray|zinc|neutral|stone|blue|sky|indigo|violet|purple|pink|rose|red|orange|amber|yellow|lime|green|emerald|teal|cyan)-[0-9]{2,3}" src/routes src/features`
   → kết quả **chỉ được** chứa: 8 file đóng băng + `dev-skip-listening-button.tsx` (dev-only, cố ý
   giữ amber để nổi bật là nút dev).
4. `npm run typecheck && npm run lint && npm run build`.
5. `npm run verify:student-bundle` — so kB chunk trang thi với số ghi ở phase 01 bước 2. Tăng > 15 kB
   thì điều tra (nhiều khả năng lucide bị import kiểu `import * as`).
6. Dựng stack local (HANDOFF §1–2), `npm run verify:all` — so số suite xanh với baseline trước plan.
7. **Đối chiếu mắt `/t/:token`** theo bảng ở §Success Criteria, trên một attempt thật, đi qua cả
   Listening lẫn Reading lẫn màn kết quả.
8. Ghi các khoản hoãn vào §Next Steps của file này (không mở plan mới nếu chưa cần).

## Todo List

- [ ] Lớp 1 — `git diff --stat` 21 file đóng bao = rỗng
- [ ] Lớp 2 — `verify:exam-theme-isolation` xanh 5/5
- [ ] Lớp 3 — grep palette, chỉ còn ngoại lệ đã ghi
- [ ] typecheck + lint + build
- [ ] `verify:student-bundle` — so kB với phase 01
- [ ] `verify:all` — so số suite xanh với baseline
- [ ] Lớp 4 — đối chiếu mắt `/t/:token` theo bảng
- [ ] Ghi khoản hoãn vào Next Steps

## Success Criteria

### Bảng đối chiếu mắt `/t/:token` — 9 điểm, tất cả phải "không đổi"

| # | Điểm kiểm | Kỳ vọng |
|---|---|---|
| 1 | Bo góc ô câu hỏi / card | **10px** (`--radius: 0.625rem`), **không** phải 14px |
| 2 | Ô đáp án ĐANG CHỌN | nền **gần đen** `oklch(0.205 0 0)`, **không** phải xanh |
| 3 | Viền mọi thành phần | `oklch(0.922 0 0)` xám trung tính, dày **1px** (không 1.5px) |
| 4 | Màu chữ phụ | xám trung tính `oklch(0.556 0 0)`, không ngả xanh |
| 5 | Focus ring | xám `oklch(0.708 0 0)`, **không** phải xanh |
| 6 | `<audio>` Listening | **KHÔNG có native controls** — §6. Không tua, không tạm dừng |
| 7 | Header dính | `sticky top-0` còn hoạt động (`display: contents` không phá) |
| 8 | Không có icon lucide nào | màn thi không được mọc icon mới |
| 9 | Màn kết quả sau nộp | đúng/sai vẫn emerald/red cũ; **không** lộ đáp án khi chưa `review_unlocked_at` (§8) |

Cách đo #1–#5 nhanh: DevTools → chọn phần tử → Computed → đọc `border-radius`, `background-color`,
`border-color`. Không đoán bằng mắt.

### Ngoài bảng

- `git diff --stat` trên 21 file đóng bao: **rỗng**.
- `verify:exam-theme-isolation`: 5/5 xanh.
- `npm run build` + `lint` + `typecheck`: xanh.
- `verify:all`: **cùng số suite xanh** như baseline trước plan (không nhiều hơn, không ít hơn — suite
  mới của phase 01 là ngoại lệ đã biết, +1).
- Grep palette: chỉ còn 9 file ngoại lệ đã ghi.

## Risk Assessment

| Rủi ro | KN | TĐ | Đối sách |
|---|---|---|---|
| Guard xanh nhưng `/t/:token` vẫn đổi (guard đọc text, không render) | Thấp | **Rất cao** | Lớp 4 là bắt buộc, không bỏ qua vì lớp 1–3 đã xanh. HANDOFF §6 nói rõ: guard đọc source là điều kiện CẦN |
| `verify:all` đỏ vì stack local (503, Kong giữ IP cũ) chứ không phải code | **Cao** | Trung bình | HANDOFF §2 — kiểm container edge runtime + `docker restart supabase_kong_examinate` TRƯỚC khi nghi code |
| Nới guard để cho xanh | Trung bình | **Rất cao** | Guard đỏ = có thứ thật sự đổi. Sửa code, không sửa guard |
| Phát hiện muộn một file đóng băng bị sửa từ phase 03 → revert làm hỏng layout phase 03 | Thấp | Trung bình | Revert file đóng băng trước, rồi sửa lại phía phase 03 cho hợp — không bao giờ ngược lại |
| Đối chiếu mắt bằng trí nhớ thay vì `git stash` | Trung bình | Cao | Key Insight 3: stash → chụp → bỏ stash → chụp |

## Security Considerations

Phase này là **cửa kiểm bảo mật cuối** của plan. Ba điều phải xác nhận bằng lệnh, không bằng niềm tin:

1. `npm run verify:no-answer-leak` xanh — không route/component nào mới hiển thị `correct_answer`
   hay `explanation` (NEVER #1).
2. `npm run verify:student-bundle` xanh — TanStack Query vẫn không vào bundle trang thi (§7), và
   `lucide-react` không kéo theo gì lạ.
3. `grep -c "<Route path=" src/app.tsx` — vẫn đúng **8** khai báo như trước plan, không route
   public mới (NEVER #8). Phase 01 chỉ *bọc* `/t/:token`, không thêm `path` nào.

Thêm: xác nhận không file nào trong `src/` mới xuất hiện chuỗi `service_role` (NEVER #7) —
`grep -rn "service_role" src/` phải rỗng.

## Next Steps

**Khoản hoãn có chủ đích, ghi lại để phiên sau không tưởng là sót:**

1. **8 file đóng băng giữ palette hardcode** (`emerald-*`, `red-*` ở `review-question-card`,
   `review-navigator`). Hệ quả: `/practice` review dùng emerald cũ chứ không dùng `--success-soft`.
   Gỡ được nếu sau này chấp nhận `/t/:token` đổi màu đúng/sai — cần quyết định riêng, không phải
   việc dọn dẹp.
2. **Lưới chọn đề trùng nhau** giữa `practice-hub-view.tsx` (phase 03) và
   `dictation-exam-picker.tsx` (phase 04). Không gộp trong plan này vì hai phase chạy song song và
   file chung sẽ có hai chủ. Gộp được bây giờ — một phiên nhỏ, một file mới trong
   `src/features/practice/components/`.
3. **`dev-skip-listening-button.tsx` giữ amber hardcode** — cố ý: nút dev phải nhìn khác hẳn UI thật.
4. **`.dark` block trong `index.css` chưa được cập nhật theo bộ token pastel.** App chưa dùng dark
   mode ở đâu cả; cập nhật khi nào thật sự bật dark mode, không phải bây giờ (YAGNI).
