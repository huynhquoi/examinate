# Tester: đợt 4 giao bài (phase 9-10), 2026-12-29

**Phạm vi:** nhánh feat/sua-trang-admin-dot-4, thay đổi chưa commit. Chạy build + eslint + 80 bước `verify:all` qua `runall.mts` (hai làn song song, local). Không chạy `:remote`, không reset DB, không deploy, không sửa source/test/doc.

## Kết quả
- Tổng: 82 lệnh (build, eslint, 80 bước verify:all). **Pass 82, fail 0.**
- Tổng dòng PASS trong log: 3491.
- Wall-clock: khoảng 2 phút 40 giây.
- Bằng chứng: `plans/261229-1125-sua-trang-admin/evidence/raw-temper-runs.json` (mảng thô, 82 mục) và `temper-results.json` (sinh bằng `buildTemperResults()` từ `~/.claude/hooks/lib/evidence-validator.cjs`, không gõ tay exit code).

## Bước bắt buộc
| Lệnh | exit | PASS |
|---|---|---|
| test:assignments | 0 | 86 |
| verify:assignments | 0 | 34 |
| verify:role-matrix | 0 | 185 |
| verify:delete-exam | 0 | 40 |
| verify:vocab-books-fn | 0 | 96 |
| verify:breadcrumbs | 0 | 120 |
| verify:student-bundle | 0 | 21 |

Thêm: test:schema 37, verify:rls 38, verify:dictation-segments 76.

## Flaky
- verify:dictation-segments pass trong run này. Chạy lại riêng: pass 76. Không tái hiện.
- test:assignments và verify:assignments chạy lại: pass (86, 34).
- Một lần chạy không đủ để kết luận hết flaky.

## Lint và build
- `npx eslint src scripts`: 0 error, 4 warning, đều ở `src/components/ui/badge.tsx` và `button.tsx` (react-refresh). Hai file này không có trong diff, nên warning có sẵn từ trước đợt này.
- Lưu ý: lệnh thực tế là `npx eslint src scripts`, không phải `npm run lint` (`eslint .`).
- `tsc -b` + `vite build` pass. Chỉ có cảnh báo chunk size.

## Báo động giả
- verify:import-exam-web có dòng `FAIL` khớp regex nhưng thật ra là PASS in thông điệp lỗi có chủ đích ("Missing authorization header"). Không phải lỗi.

## Độ phủ theo acceptance criteria (study-context.json)
Runner không có coverage tool, nên không có số line/branch. Đánh giá theo AC:

| AC | Tự động | Khoảng trống |
|---|---|---|
| AC1 quyền | Có: assignments.sql (42501), role-matrix, rls, verify-assignments | Không |
| AC2 đề xong | Có: assignments.sql | Không |
| AC3 sổ từ | Có: assignments.sql | Không |
| AC4 quá hạn, sửa hạn | Có: late/overdue, assignment_set_due | Không |
| AC5 chặn xoá | Có: 409 has_assignments kèm tên lớp (delete-exam, vocab-books-fn); ẩn → status hidden | Nhãn "đang ẩn" phía GV là UI, không test |
| AC6 UI tab và trang admin | **Không** | Không có component test hay e2e. verify:assignments chỉ đi HTTP |
| AC7 trang chủ | Payload có: verify-assignments | Link đúng đề/sổ là UI, không test. Cô lập lỗi không test |
| AC8 bundle | Có: verify:student-bundle | Không |

## Nhánh lỗi chưa có test
1. `supabase/functions/_shared/assigned-classes.ts` `rejectIfAssigned`: query bài giao lỗi → 500 `db_error`, "Chưa xoá gì". Đây là chốt fail-closed trước khi xoá media và DB. Không có test.
2. `supabase/functions/student-home/home-assignments.ts` `loadHomeAssignments`: RPC lỗi → trả null (đúng AC7), nhưng chưa test. Nếu `data` là null mà không có `error`, `.map` ném lỗi, `Promise.all` reject, student-home trả 500. Lỗ hổng cô lập nhỏ.
3. Rủi ro phase 9: `assignment_progress` gọi theo từng em, đo lớp 50 em chưa nằm trong suite.
4. Hạn 23:59:59 theo giờ máy người giao chỉ có ở UI, không test.

## Gợi ý test (chưa viết)
1. Fake client cho `rejectIfAssigned`: lỗi query → 500 `db_error`, không gọi delete.
2. Fake admin cho `loadHomeAssignments`: lỗi → null; `data` null → phải có guard.
3. Component test: form giao (chặn hạn quá khứ, dòng nhắc Thi thử), hộp xoá (ghi tên lớp, nói lượt học viên còn), link thẻ trang chủ.
4. Đo `assignment_progress` với lớp 50 em, đưa vào verify.

## Sửa đề xuất (chưa sửa)
- `home-assignments.ts`: `(data ?? []) as AssignmentRow[]`.

## Câu hỏi chưa giải quyết
- Chưa chạy UI thật (trình duyệt) cho AC6 và AC7. Ngoài phạm vi lệnh này, cần người hoặc vòng browser riêng.
- Đo hiệu năng 50 em chưa có số liệu trong suite.

**Status:** DONE_WITH_CONCERNS
