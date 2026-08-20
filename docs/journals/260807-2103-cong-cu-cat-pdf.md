# Forge + Review: Công cụ cắt trang PDF (client-side) cho giáo viên

**Date**: 2026-08-07 21:03
**Severity**: Không áp dụng (phiên thành công)
**Component**: PDF cutter tool, teacher UI, client-side file manipulation
**Status**: Resolved

## What Happened

Brainstorm xác định 2 piece riêng — Piece A: cắt trang PDF client-side, tải về (không upload) và Piece B: feed PDF vào Gemini API để sinh JSON/Excel (defer sang phiên khác). Session này chỉ xây Piece A.

Quy trình: brainstorm → plan (3 phase) → implementer (phase 01 + 02, sequential) → reviewer + tester parallel (review code, kiểm verify script độc lập) → live E2E browser (Puppeteer vs real dev stack, người dùng thật, đề thật).

Commit `bc5f99a` xong, không push.

## The Brutal Truth

Sợ nhất lúc code dùng Web API browser (`File`, `Blob`, `download` link) là sẽ có chỗ lùm xùm về bytes/clamp — lúc cut 3 trang ở giữa một file 200 trang, phải đúng content (không phải đoán), không phải chỉ đúng count. Planner dự phòng bằng verify script Node-testable — không chạy browser, chỉ `pdf-lib` đọc raw bytes, kiểm page width (identity, không phải magic number). Tương tự khi tester chạy lại: kiểm assertion là **page width**, không chỉ "có 4 trang".

Khoảnh khắc lùm xùm thực sự xảy ra ở Phase 03 — khi Puppeteer drive browser thật qua dev stack, thấy network tab có 2 request `.woff2` (Montserrat bold 700). Không phải PDF content leak, đó là browser tự fetch font lần đầu gặp text đậm — same-origin, hoàn toàn bên ngoài PDF pipeline. Nhưng nó sâu cắt đi literal phrasing "Network tab phải TRỐNG" → phải ghi lại "gần như trống" + giải thích.

Giấc mộng test-ngay-phase-03 bị "test tay 1" chết: không có cuốn sách TOEIC scanned thực tế để cắt. Synthetic 10-page fixture chứng minh mech đúng; không chứng minh offset + timing trên 500 trang. Chấp nhận là một gap, không check-off checkboxes.

## Technical Details

**Kiến trúc pure-lib:**
- `validate-pdf-file.ts` + `cut-pdf-pages.ts`: Uint8Array in/out, Node-testable, không browser, không import side-effect
- `pdf-lib` là dependency duy nhất (lightweight, MIT, 100KB gzipped)
- Bytes check: `byteLength > MAX_PDF_BYTES` → dừng lại, không ghi nhớ state

**React hook `usePdfCutter`:**
- `useRef` giữ bytes (Uint8Array), không `useState` (tránh re-render vô ích)
- `file input` → validate → `useMemo` tính preview pages → `cut` → `download` via `Blob` + `createElement('a')` trick

**Route + nav:**
- `/teacher/tools/pdf-cutter` (inside `RequireAuth`)
- Menu entry "Công cụ cắt PDF" at `/teacher` sidebar
- No manual chunks added for pdf-lib — webpack default split work fine

**Error handling:**
- File too large: bilingual message (VN: "Tệp quá lớn...", EN: "File exceeds...")
- Invalid PDF: catch parse error, clear state, user pick again immediately
- Button disabled during processing (race-safe)

**Verify script output:**
```
✓ 10-page PDF cut [3,6] → 4 pages
✓ Page identity preserved (width 203/204/205/206)
✓ Page order correct
✓ Over-limit 520MB blocked (exit 1)
```

## What We Tried

1. **Implementer phase 01** (pure lib + verify) → passed typecheck/lint, verify script green on first run
2. **Implementer phase 02** (React + route) → passed typecheck/lint, bundlesize no regression
3. **Reviewer independent** → diffed all touched files, checked RLS implications (none — PDF operations are **metadata-free**, no exam tables touched), confirmed zero `correct_answer` or Piece-B references anywhere
4. **Tester independent** → re-ran verify script, checked test fixture truly asserts **page identity** (width), not just count — caught weak-test risk before it could hide
5. **Live Puppeteer E2E** → real browser, real dev stack, logged in as `gv@examinate.local`, synthetic 10-page fixture, verified download content byte-for-byte, tested reject on oversized, tested recovery (small file after large-file block works again), tested unauth redirect from tool route

## Root Cause Analysis

Không áp dụng. Phiên này không có lỗi. Một gap thực sự (font requests) được tìm ra là bình thường, không phải sự cố.

## Lessons Learned

1. **Pure-lib shape từ audio-cutter transfer sang PDF-cutter đúng không phải tình cờ.** Uint8Array in/out + Node-test-first + React hook wrapper là mô hình đúng, không phải cố định cho audio. Dùng lại cho chứng thực tệp, ảnh crop, media processing — giảm entropy khi thêm thứ mới.

2. **Phân biệt "weak test" (count) vs "strong test" (identity)** là việc plan phải ghi rõ, **trước khi** implementer code. Tester độc lập đảm bảo assertion đó giữ nguyên, không bị "tối ưu" thành check-count chớp mắt.

3. **Live browser automation (Puppeteer) tìm thứ ma (font requests) mà DevTools-eyeball-only có thể miss hoặc dismiss.** Không cần CI permanence; một lần dùng `automate-browser` kỳ này tìm được 1 real finding có giá trị. Cân nhân lực manual test.

4. **Honesty discipline: để checkbox unchecked khi thực sự chưa test.** "Real scanned book" là gap, không phải "hoàn thành + quên check mark". Phase file ghi danh sách và check status, không phải status sinh ra để quên nó.

5. **Piece A/B tách biệt là đúng.** Piece A (cut PDF thuần) không phụ thuộc Gemini, RLS, hoặc bất kỳ chi tiết exam nào → đơn giản, test được, tái sử dụng. Piece B (AI extract) yêu cầu mock data, validator, transformer — hoàn toàn phạm trù khác, đợi phiên riêng.

## Next Steps

1. **User preview** — giao dev stack local lên, user cắt thử từ cuốn sách thật nếu có sẵn
2. **Deploy** — Vercel staging khi preview approve
3. **Piece B** (AI extract PDF → JSON/Excel) — brainstorm + plan riêng, **không ép vào phiên này**
4. **Học sinh UX** (if requested future) — preview khi nộp bài, xem được attachment (nếu GV tải Excel thừa), nhưng không cắt

---

**Output:**
- Brainstorm report: `plans/reports/brainstorm-260807-2103-pdf-page-cutter-teacher-tool.md`
- Plan & phases: `plans/260807-2103-cong-cu-cat-pdf/`
- Commit: `bc5f99a` (unshipped)
- Evidence: `plans/260807-2103-cong-cu-cat-pdf/evidence/`
