---
status: pending
work_type: feature
spec_waived: "Tắt — không cần lớp spec (Recommended cho project này)"
created: 2026-07-28
---

# TOEIC Test Platform (examinate)

Web app thi thử TOEIC full test cho một GV + lớp đóng ~30 học sinh, **thi online tại nhà**.

> **PHIÊN MỚI: đọc [HANDOFF.md](HANDOFF.md) TRƯỚC.** Nó chứa chi tiết môi trường (port 553xx, psql trên host, restart edge runtime) và các bẫy đã mất thời gian một lần — những thứ không suy ra được từ code.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — schema, hằng số TOEIC, danh sách NEVER, cấu hình bắt buộc.
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260728-1048-toeic-platform-design.md) — vì sao mỗi quyết định lại như vậy.

Stack: React 18 + Vite · Tailwind + shadcn/ui · Supabase (Postgres/Storage/Edge Functions) · Vercel.
**TanStack Query chỉ trong subtree `/teacher`** — trang thi của HS dùng `fetch` thuần, vì nguồn sự thật của đáp án là localStorage chứ không phải server cache. Provider đặt trong route GV là rào cấu trúc, không phải quy ước.

---

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc |
|---|-------|-----------|--------|-----------|
| 01 | [Bootstrap & cấu hình bảo mật](phase-01-bootstrap-and-config.md) | 🟡 local xong | S | — |
| 02 | [Schema + RLS + seed](phase-02-schema-rls-seed.md) | 🟢 xong | M | 01 |
| 03 | [Excel importer + validator](phase-03-excel-importer-validator.md) | 🟢 xong | L | 02 |
| 04 | [Edge Function `start-attempt`](phase-04-start-attempt-edge-function.md) | 🟢 xong | M | 02, 03 |
| 05 | [UI Reading + đồng bộ đáp án](phase-05-reading-ui-and-answer-sync.md) | 🟢 xong | L | 04 |
| 06 | [Chấm điểm + clamp + cron](phase-06-submit-grading-and-cron.md) | 🟢 xong | M | 05 |
| 07 | [Audio layer Listening](phase-07-listening-audio-layer.md) | 🟢 xong | L | 06, **03 (duration)** |
| 08 | [Trang GV: students + tokens](phase-08-teacher-students-and-tokens.md) | 🟢 xong · ⚠️ phần token bị thay | M | 02 |
| 09 | [Kết quả + xem lại bài](phase-09-results-and-review.md) | 🟢 xong | M | 06 |

> **Phase 08 — phần "sinh token hàng loạt" đã bị thay.** Plan [260805-1422 link lớp](../260805-1422-link-lop-thay-link-tung-em/plan.md) bỏ hẳn đường sinh một link cho mỗi học sinh, đổi sang link lớp + nhập họ tên. Phần `students` CRUD của phase 08 giữ nguyên và trở thành **bắt buộc** (roster là cửa gác duy nhất). Đọc plan đó trước khi dựng lại bất cứ thứ gì quanh `exam_attempts.token`.

**Mốc ship thật nằm ở cuối phase 06** — lúc đó đã có bài thi Reading-only hoàn chỉnh, chấm được điểm, tổ chức thi thật với lớp được ngay. Phase 07 (audio) là phần phức tạp nhất và được đẩy xuống sau mốc đó có chủ đích.

## Chạy song song được

- **08 chỉ cần 02.** Có thể làm song song với 04–07. Nhưng phase 04–06 cần một attempt để test → dùng seed SQL (định nghĩa ở phase 02) thay vì chờ 08.
- **09 cần 06.** Không song song được với 06.
- Còn lại là chuỗi tuyến tính.

## Phụ thuộc ngược cần xử lý sớm

**Phase 07 cần `audio_duration_seconds` của từng file — dữ liệu đó phải do phase 03 ghi vào.**
Không có duration từng part thì không tính được "reload xong đang ở part nào" khi resume. Thêm cột lúc làm phase 03 (rẻ), phát hiện lúc làm phase 07 thì phải quay lại sửa importer và re-import đề (đắt).

## Khác biệt so với CLAUDE.md §10

1. **Thêm phase 01 (bootstrap).** §10 bắt đầu thẳng ở schema, nhưng chưa có repo, chưa có Vite app, chưa có project Supabase. Các cấu hình bảo mật ở §9 phải xong TRƯỚC commit đầu tiên — không phải việc dọn sau.
2. **Logic chấm điểm viết thành plpgsql function**, không viết trong Edge Function. Cả `submit-attempt` lẫn cron auto-grade cùng gọi một hàm — một implementation, hai đường vào. Chi tiết ở phase 06.
3. **Thêm cột `answer_check` vào template Excel.** Validator đếm được số câu và format, nhưng một ô đáp án ghi sai thì nó im lặng — mà đó là loại lỗi hỏng cả đề. Nhập đáp án 2 lần độc lập rồi đối chiếu tự động là biện pháp duy nhất bắt được. Chi tiết ở phase 03.

## Chặn ngoài code

**Bảng `score_conversion` chưa có dữ liệu.** Mỗi form đề TOEIC có bảng quy đổi raw→scaled riêng, không suy ra bằng công thức. Cần lấy từ cuối sách nguồn hoặc chọn một bảng công bố dùng chung. Chặn phase 02 (seed) và phase 06 (chấm điểm). Không chặn phase 01, 03, 04, 05.

## Rủi ro chính

| Rủi ro | Phase | Giảm thiểu |
|--------|-------|-----------|
| Rò `service_role` key → sụp toàn bộ RLS | 01 | gitleaks hook + repo private + key chỉ trong Edge Function secrets |
| Sai 1 ô đáp án khi nhập đề → hỏng cả đề, validator không bắt được | 03 | Nhập đáp án 2 lần độc lập, đối chiếu tự động |
| Audio neo wall-clock + mạng chập chờn → HS mất giờ oan | 07 | `stall_credit_seconds`, cap 180s |
| Mất bài do đóng tab / sập máy | 05, 06 | Snapshot 120s + cron auto-grade phần đã sync |
| `beforeunload` không bắn khi browser crash | 05 | Không phụ thuộc sự kiện — giữ nhịp 120s |
