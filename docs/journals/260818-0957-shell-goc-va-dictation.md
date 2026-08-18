# Shell gốc `/` + luyện nghe đục lỗ `/dictation`

**Ngày**: 2026-08-18
**Trạng thái**: Xong, đã commit (`54011f3`)

## Đã làm gì

Đổi route gốc `/` từ redirect thành shell có identity gate + sidebar (mirror đúng `RequireAuth`/`TeacherShell` bên `/teacher`), bọc nguyên vẹn `/practice` hiện có. Thêm route con `/dictation` — luyện nghe đục lỗ (cloze/dictation) cho TOEIC Part 1-4, dựa trên Edge Function đọc mới `dictation-start`.

Luồng: brainstorm (chốt kiến trúc shell + cách phục vụ transcript an toàn) → create-plan (4 phase) → red-team 3 reviewer (Security Adversary, Failure Mode Analyst, Assumption Destroyer — 21 finding thô, gộp còn 15, tất cả Accept và fix thẳng vào plan trước khi code) → takumi code discipline: forge 3 phase tuần tự qua implementer subagent → temper (verify suite xanh hết) → **hai vòng sửa bug thật** dựa trên chính người dùng bấm thử app đang chạy → inspect (reviewer, 8/10, 0 lỗi critical, SEALED) → deliver (project-manager sync, doc-writer, evidence-gate SEALED, commit, không dấu vết AI theo CLAUDE.md §11).

## Phát hiện kiến trúc quan trọng

`_shared/assert-no-secrets.ts` (`assertNoSecretsInPayload`) chặn cứng key `transcript` — cùng nhóm `correct_answer`/`explanation`. Ý định ban đầu ("thêm field `transcript` vào response `practice-start`") sẽ crash 500 mọi request. Buộc phải dựng **cổng đọc thứ ba** hoàn toàn tách biệt (`dictation-start`): không bao giờ đọc bảng `questions`, dùng allowlist runtime (`assertPayloadKeysSubset`) thay cho blacklist làm lưới an toàn thay thế.

## Hai bug thật tìm được sau khi verify suite đã xanh

Cả hai được người dùng phát hiện bằng cách tự bấm thử `/dictation` đang chạy (một cái qua ảnh chụp màn hình thực tế), **không phải qua test tự động**:

1. **Đục nhầm tag giọng đọc.** `blank-transcript.ts` loại trừ nhãn người nói bằng luật "từ ngay trước gap bắt đầu bằng `:`" (giả định dạng "Man:"/"Woman:"). Transcript ETS thật dùng "M-Au"/"W-Br"/"M-Cn" — KHÔNG có dấu `:`, chỉ cách bằng khoảng trắng — nên lọt qua luật cũ và bị đục thành ô trống. Sửa bằng thêm `SPEAKER_TAG_RE = /^[MW]-[A-Za-z]{2,4}$/` vào điều kiện loại trừ trong `isEligible()`, giữ nguyên luật cũ (không thay thế).
2. **Phạm vi hẹp hơn nhu cầu thật.** Ban đầu chỉ Part 3/4 (quyết định lúc brainstorm: "Part 1/2 câu quá ngắn không có giá trị luyện tập"). Dùng thử thật cho thấy cần cả Part 1-2, và Part 1 cần hiện ảnh mô tả kèm audio (không ảnh thì không biết đang mô tả gì). Mở rộng `DICTATION_PARTS = [1,2,3,4]`, thêm `image_url` xuyên suốt: cột DB → `signMediaPaths` → `imagePath` trong allowlist → type client → `DictationPlayer` render `<img>` khi có.

## Bài học

**Verify suite xanh không chứng minh tính năng đúng nhu cầu thật.** Test tự động (typecheck, lint, `verify:offline`, `verify:all`, `verify:student-bundle`) chứng minh code làm đúng những gì fixture giả định — fixture ban đầu dùng nhãn "Man:"/"Woman:" sạch sẽ, không phản ánh định dạng transcript ETS thật ("M-Au", không dấu `:`). Cả hai bug chỉ lộ ra khi có người thật bấm qua giao diện thật với nội dung thật. Sau khi sửa, đã bổ sung fixture riêng cho cả hai trường hợp thật (`FIXTURE_ACCENT_TAGS` trong `verify-dictation-blanks.ts`, group Part 1/2 có transcript trong `verify-dictation-fn.ts`) để không tái phát.

## Tham chiếu

- Brainstorm: `plans/reports/brainstorm-260817-2202-shell-goc-va-luyen-nghe-duc-lo.md`
- Plan + phase + Red Team Review (15 finding, đã dispositioned): `plans/260817-2202-shell-goc-va-luyen-nghe-duc-lo/`
- Evidence (temper/inspection): `plans/260817-2202-shell-goc-va-luyen-nghe-duc-lo/evidence/`
- Commit: `54011f3`
- File chính đã tạo: `src/routes/practice-shell.tsx`, `src/routes/dictation.tsx`, `src/features/dictation/**`, `src/lib/dictation/blank-transcript.ts`, `supabase/functions/dictation-start/`, `supabase/functions/_shared/dictation-payload.ts`
