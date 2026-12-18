# Review phase 03 — ôn flashcard FSRS (feat/vocab-flashcard, chưa commit)

Score: 8.6/10 · Critical 0 · Decision: SEALED

## Phạm vi
Function `vocab` (due/review/fsrs-scheduler), `student-home` (vocabDue), hook phiên ôn + 4 component + route `/vocab/review`, ô trang chủ, nút Ôn tập ở `/vocab`, guard bundle, verify script, runbook. Đọc code toàn bộ; `npm run typecheck` sạch. Không chạy verify script (tester đang chạy).

## Critical
Không có.

## High
Không có.

## Medium
**M1. ts-fsrs nạp bằng top-level await cho MỌI action** — `supabase/functions/vocab/fsrs-scheduler.ts:4` (import chuỗi từ `index.ts:8,10`).
Kịch bản: `npm:ts-fsrs` lỗi tải/boot trên edge runtime remote (đã tự nhận trong docs: "mới chỉ chạy thử local") → function `vocab` BOOT_ERROR → list/create/update/deck-* (đang chạy ổn từ phase 01–02) sập theo, không chỉ ôn tập.
Sửa (nếu muốn thu hẹp blast radius): `await import('./fsrs-scheduler.ts')` bên trong `handleDue`/`handleReview`. Chấp nhận được giữ nguyên vì smoke sau deploy đã ghi trong runbook; chỉ là rủi ro đã biết.

**M2. A11y: lật thẻ làm mất focus, không thông báo** — `flashcard.tsx:48-52`, `vocab-review.tsx:17-28`.
Nút "Lật thẻ" bị unmount khi lật (focus về body), mặt sau/nút chấm xuất hiện không có `aria-live`/chuyển focus. Người dùng bàn phím/screen reader phải Tab lại từ đầu trang. Sửa: bọc vùng nghĩa trong `aria-live="polite"` hoặc focus vào nhóm nút chấm sau lật.

## Low
- **L1.** `use-vocab-review-session.ts:75` — khi 409 vẫn `advance(rating)` nên tally ghi mức học viên bấm dù server KHÔNG áp (mức của request thắng cuộc mới đúng). Tổng kết có thể lệch nhẹ; đúng số thẻ. Chấp nhận, hoặc không cộng tally ở nhánh 409.
- **L2.** `vocab-review.tsx:19` — phím Space bắt ở `window`, chỉ loại INPUT/TEXTAREA/SELECT/contentEditable. Focus đang ở link/nút khác (sidebar) bấm Space sẽ lật thẻ và `preventDefault` chặn kích hoạt nút đó. Nên loại thêm `a, button` ngoại trừ chính nút Lật thẻ.
- **L3.** `use-vocab-review-session.ts:51-54` — `finishBatch` lỗi mạng khi lấy lô kế → giả `{cards: []}` → hiện "Hết thẻ đến hạn" dù còn thẻ. Sai thông điệp (nhẹ), F5 là có lại.
- **L4.** `use-vocab-review-session.ts:98` — nhánh `batch.cards.length === 0 && reviewed > 0` là mã chết (không đường nào `startBatch` lô rỗng sau khi đã ôn); bỏ được cho gọn.
- **L5.** `vocab-api.ts:141` — `vocabDue` chỉ kiểm `Array.isArray(cards)`, không kiểm `previews`; payload hỏng sẽ ném ở `ReviewRatingButtons`. Server luôn trả đủ nên chỉ là phòng thủ.

## Nit
- `verify-vocab-review-fn.ts` không có ca xoá bộ giữ cột FSRS (acceptance #4 vế "xoá"): chỉ kiểm update deckId. Vế xoá do FK `on delete set null (deck_id)` + SQL test phase 01/02 phủ; không thấy hồi quy.

## Đã verify (đọc code, đối chiếu)
- **FSRS:** `toCard` dựng `Date` thật cho due/last_review; `fromCard` ra ISO + cột khớp migration (state 0–3, reps/lapses/scheduled_days ≥ 0, learning_step ≥ 0, double precision cho stability/difficulty, `schedule_status` text). `now` luôn `new Date()` server; client chỉ gửi rating/reps. Cấu hình scheduler một instance, FSRS-6, fuzz tắt → preview tất định, khớp `previews` ↔ kết quả review.
- **Chống chấm đúp:** so `row.reps !== reps` (409) rồi `UPDATE ... eq(id) eq(student_id) eq(reps)` + `select('id')` rỗng → 409: compare-and-set nguyên tử ở DB, 2 request song song cùng reps chỉ 1 thắng; ts-fsrs luôn tăng reps nên reps luôn đổi. reps khổng lồ không tới được UPDATE (409 trước). Client: `sendingRef` chặn double-tap trước re-render, 409 → sang thẻ kế, lỗi khác → báo tại chỗ, thử lại được (retry sau timeout → 409 → advance đúng).
- **Quyền sở hữu:** `studentId` từ `resolveIdentity` ở `index.ts`; mọi query `.eq('student_id')`; due dùng lại `resolveDeckFilter` (bộ người khác/không có → `rejectIdentity` 403 gộp, sai định dạng → 400); review thẻ lạ/không tồn tại cùng 403, 409 chỉ phát sau khi đã xác nhận sở hữu (không lộ thẻ người khác). Không đụng token khi 403 (`PracticeRejectedError` chỉ hiển thị).
- **student-home:** đếm head nằm trong `Promise.all`, không thêm round-trip/resolveIdentity, cùng định nghĩa `due_at <= now` (index `(student_id, due_at)` có sẵn). Mọi lỗi → 500 cả trang chủ là hành vi sẵn có của `loadHomeStats` (cả 5 truy vấn cùng ngữ nghĩa); runbook cảnh báo đúng thứ tự db push trước. Client: `vocabDue?` optional + `typeof === 'number'` → function cũ thì ẩn ô.
- **Hook:** `rate` chặn khi chưa lật/đang gửi/đã vào tổng kết; closure không cũ vì không có `rate` song song; `key={deck}` remount sạch; lỗi load không xoá token, có Thử lại + Về sổ từ; `continueWith` = `startBatch` nhận lô đã prefetch; tally tích luỹ qua các lô. Phím: bỏ qua `repeat`, modifier, ô nhập; 1–4 chỉ sau khi lật.
- **Bundle:** frontend không import ts-fsrs (`grep ts-fsrs src package.json` = 0); guard mới kiểm `external` của đồ thị tĩnh main.tsx + đối chứng đi từ `vocab/index.ts` thấy ts-fsrs → guard có nghĩa, không đúng vì hồ đồ.
- **UX:** nhãn khoảng ôn `formatReviewInterval` làm tròn từng đơn vị (3570s → 1 giờ), ca trong verify-vocab-text khớp acceptance; `pointer-fine:` hợp lệ (Tailwind 4); loa ẩn khi không hỗ trợ, `cancel()` trước `speak()`; lưới 4 cột `px-1` ổn ở ≥320px; breadcrumb đúng.
- **Docs:** thứ tự db push → functions (vocab, student-home, 4 xem lại) → vercel → verify:all:remote; "đủ 16" khớp `supabase/functions` (16); rollback đúng (bảng giữ nguyên). Điều kiện tiên quyết B2 nêu rõ.
- **Quy tắc §11:** mọi file < 200 dòng (lớn nhất 133), comment một dòng tiếng Anh, không trừu tượng thừa; `REVIEW_RATINGS` dùng chung 2 nơi (không lặp).

## Câu hỏi còn mở
1. ts-fsrs trên edge runtime REMOTE chưa chạy thử (chỉ local, và chưa thử máy thật) — chấp nhận qua smoke sau deploy, hay bọc dynamic import (M1)?
2. `verify:vocab-review-fn` chỉ chạy local (không có trong `verify:all:remote`); đúng ý đồ vì cần service-role fixture?

## Re-check (sau sửa)
Typecheck sạch. Đọc lại flashcard.tsx, vocab-review.tsx, use-vocab-review-session.ts, review-session-summary.tsx, ca 2030 trong verify-vocab-review-fn.ts.

### Resolved
- **M2 focus khi lật:** root `tabIndex=-1` + `role=group` + aria-label đổi theo mặt; effect focus `[card.id, flipped]`. Mất focus sau lật/chuyển thẻ hết; screen reader nghe label mặt sau. Không hồi quy: root không phải button nên `ownsKeys` false → Space/1–4 vẫn tới handler; effect không có cleanup/closure cũ.
- **L2 Space:** `ownsKeys` (button/a/input/textarea/select/[role=button]/contenteditable) đúng. Space trên nút Lật thẻ → click native → flip (không mất đường lật); Space trên loa → chỉ phát âm.
- **L1 409:** `advance(null)` không cộng tally; `advance` dùng batch/index của lần gọi `rate`, `sendingRef` chặn song song → không closure cũ.
- **L3 summary lỗi:** `'checking' | 'failed' | DueBatch` nhất quán ở hook/phase/component; `failed` hiện thông báo đúng, không còn nói "hết thẻ".
- **L4 nhánh chết:** lô rỗng → `empty`, summary chỉ đến sau finishBatch. Gọn.
- **Tester gap:** ca now/dueAt 2030 có trong verify (đã thấy, chưa chạy theo yêu cầu).

### NOT CHANGED, đánh giá
- **Top-level await ts-fsrs:** lý do chấp nhận được (bundle tĩnh của deploy, dynamic import npm: có rủi ro bị loại; static đã chạy local 1.74.2). Rủi ro còn lại = đã biết, đã giảm bằng smoke sau deploy + rollback trong runbook. Không chặn.
- **previews không validate client:** YAGNI, server sở hữu payload. Đồng ý.
- **Nit xoá bộ:** verify-vocab-deck-fn phủ. Đồng ý.
- **Open Q2:** đúng ý đồ.

### New (nhẹ, không chặn)
- Nit: `failed` ở summary không có nút thử lại (chỉ "Về sổ từ"); F5 là đủ.
- Nit: nếu người dùng Tab vào nút chấm rồi bấm phím 1–4, `ownsKeys` bỏ qua (nút tự xử lý Enter/Space nên không mất chức năng).
- Focus lúc mount thẻ đầu tiên: chủ ý (phím tắt cần), không phải lỗi.

Open còn lại: chỉ rủi ro ts-fsrs trên runtime remote (đã chấp nhận, smoke sau deploy).
