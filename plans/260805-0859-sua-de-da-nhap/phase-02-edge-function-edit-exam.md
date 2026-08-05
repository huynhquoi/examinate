# Phase 02 — Edge Function `edit-exam`

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** L · **Phụ thuộc:** 01

Function thứ 8. Ba action: `read` · `save-group` · `upload-media`. JWT bắt buộc — GV có tài khoản.

## Context

- [plan.md](plan.md) · [phase 01](phase-01-migration-edit-exam-group.md) · [biên bản brainstorm](../reports/brainstorm-260804-2205-sua-de-da-nhap.md)
- Mẫu để bắt chước từng dòng: `supabase/functions/import-exam/` — cùng hình dạng (JWT → xác định GV → định tuyến action → module riêng mỗi action), cùng cách sinh signed upload URL
- Cảnh báo cần đọc trước khi viết `read`: `supabase/functions/get-result/index.ts` header, và `supabase/functions/_shared/result-payload.ts` header
- Dùng lại: `_shared/http.ts`, `_shared/signed-urls.ts` (`signMediaPaths`, `BUCKET`, `SIGNED_URL_TTL_SECONDS`)
- Validator dùng lại: `scripts/lib/exam-import/validate-question-rows.ts` → `checkAnswers`, `checkOptions`, `checkPassages`

## Key Insights

**`action=read` là lối ra THỨ HAI của `correct_answer` trong cả hệ thống.**
Lối thứ nhất là `get-result`, và nó có nguyên một khối comment cảnh báo. File này cần khối tương đương. Khác biệt: `get-result` gác bằng token + `review_unlocked_at`; ở đây gác bằng **quyền sở hữu đề**. Thiếu phép kiểm đó = mọi tài khoản đăng nhập đọc được đáp án của mọi đề.

**Payload của `read` CỐ Ý chứa bí mật** → **KHÔNG** chạy `assertNoSecretsInPayload`. Đúng sự bất đối xứng đã có ở `result-payload.ts` (nhánh khoá thì assert, nhánh mở thì không). Ghi rõ ở comment, nếu không người sau sẽ "sửa" bằng cách thêm assert và làm sập trang.

**Validate LẠI ở server, dù client đã validate.** Cùng lý do đã ghi ở `write-exam-action.ts`: client giữ state giữa hai bước nên sửa được trước khi gửi. Đây là cửa duy nhất vào DB.

**`examId` KHÔNG được sinh ở đây** (khác `import-exam`). Đề đã tồn tại. `upload-media` nhận `examId` từ client rồi **kiểm quyền sở hữu** — không kiểm thì GV A upload được vào thư mục đề của GV B.

**Thêm function mới → `npm run db:stop && npm run db:start`.** `docker restart` KHÔNG đủ: danh sách function được nướng vào container lúc TẠO (HANDOFF §2). Triệu chứng là 404 ở function mới trong khi function cũ vẫn chạy.

## Requirements

### `POST /edit-exam?action=read`

Body: `{ examId }`. Kiểm `exams.created_by = teacherId` → sai thì 403.

```jsonc
{
  "exam": { "id", "title", "is_published", "duration_listening", "duration_reading" },
  "groups": [{
    "id", "part", "order_index",
    "audio_url", "audio_duration_seconds", "image_url",
    "audio_view_url": "/storage/v1/…?token=…" | null,   // path TƯƠNG ĐỐI
    "image_view_url": "…" | null,
    "passages": [], "transcript": null,
    "questions": [{ "id", "question_no", "question_text",
                    "option_a", "option_b", "option_c", "option_d",
                    "correct_answer", "explanation" }]
  }],
  "attempts": { "total": 30, "submitted": 28, "in_progress": 0, "review_unlocked": 12 }
}
```

`attempts` để phase 04 hiện cảnh báo. `review_unlocked` = số attempt có `review_unlocked_at IS NOT NULL` → cảnh báo "HS đã xem đáp án cũ".

Sắp xếp `groups` theo `(part, order_index)`, `questions` theo `question_no`. Cùng thứ tự với timeline nghe.

**Signed URL: `signMediaPaths` dùng lại nguyên, TTL 3h.** Trả path TƯƠNG ĐỐI — `SUPABASE_URL` ở local là `http://kong:8000`, URL đầy đủ không resolve được ngoài container (HANDOFF §2).

### `POST /edit-exam?action=save-group`

Body: `{ examId, group: {...}, questions: [...] }`.

1. Kiểm `exams.created_by = teacherId` → 403
2. Mọi path media trong body phải khớp `^{examId}/` → 400. Cùng lỗ hổng mà `write-exam-action.ts:59-69` đã bịt
3. Validate lại bằng `checkAnswers` / `checkOptions` / `checkPassages` → 400 kèm thông điệp tiếng Việt
4. `rpc('edit_exam_group', { payload: { ...body, teacher_id: teacherId } })`
5. Lỗi RPC → tách TOKEN ở message, dịch sang tiếng Việt (bảng dưới)
6. Thành công → xoá `orphaned_media` khỏi bucket. **Lỗi xoá KHÔNG làm hỏng request** — DB đã đúng, file mồ côi vài trăm KB là vô hại. `console.error` rồi trả 200
7. Trả `{ ok: true, regraded, changed }`

| TOKEN từ RPC | HTTP | Tiếng Việt |
|---|---|---|
| `EDIT_NOT_OWNER` | 403 | Đề không tồn tại hoặc không thuộc tài khoản này. |
| `EDIT_PUBLISHED` | 409 | Đề đang mở. Rút đề ở trang Đề thi trước khi sửa. |
| `EDIT_GROUP_NOT_FOUND` | 404 | Nhóm câu không thuộc đề này. Tải lại trang. |
| `EDIT_QUESTION_SET_MISMATCH` | 400 | Danh sách câu không khớp với nhóm. Tải lại trang. |
| *(khác)* | 500 | Ghi DB thất bại. |

### `POST /edit-exam?action=upload-media`

Body: `{ examId, fileNames: string[] }`.

1. Kiểm sở hữu đề → 403
2. Mỗi tên file: chặn `/` và `..` → 400 (copy nguyên từ `import-exam/index.ts:91`)
3. Path = `${examId}/${crypto.randomUUID()}-${name}` — **path MỚI, không đè path cũ**
4. `createSignedUploadUrl(path)` cho từng file
5. Trả `{ uploads: [{ name, path, token }] }`

Vì sao path mới: đè path cũ thì upload đứt giữa chừng là mất luôn file đang dùng lúc thi, và CDN có thể còn giữ bản cũ dù DB đã đổi.

### Phi chức năng

- `verify_jwt = true` (mặc định — **không** thêm entry vào `config.toml`, giống `import-exam`)
- Deno import `npm:@supabase/supabase-js@2`, **không** `jsr:` (JSR trả 403 do Cloudflare)
- Mỗi file < 200 dòng

## Architecture

```
supabase/functions/edit-exam/
  index.ts             preflight → JWT → teacherId → định tuyến 3 action
  read-exam-action.ts  đọc đề + đếm attempt + signMediaPaths
  save-group-action.ts validate → rpc → xoá media mồ côi → dịch lỗi
  upload-media-action.ts  kiểm sở hữu → signed upload URL vào path MỚI
  owns-exam.ts         hàm chung: exams.created_by = teacherId?  (3 action đều gọi)
```

`owns-exam.ts` tách riêng vì cả ba action đều cần và đây là phép kiểm không được phép quên ở bất kỳ action nào.

## Related Code Files

**Tạo:**
- `supabase/functions/edit-exam/index.ts`
- `supabase/functions/edit-exam/read-exam-action.ts`
- `supabase/functions/edit-exam/save-group-action.ts`
- `supabase/functions/edit-exam/upload-media-action.ts`
- `supabase/functions/edit-exam/owns-exam.ts`
- `scripts/verify-edit-exam.ts`

**Sửa:**
- `package.json` — `verify:edit-exam`, nối vào `verify:all`

**Đọc để tham chiếu (KHÔNG sửa):**
- `supabase/functions/import-exam/index.ts` — mẫu JWT + định tuyến + signed upload URL
- `supabase/functions/import-exam/write-exam-action.ts` — mẫu kiểm path media + validate lại
- `supabase/functions/get-result/index.ts` — mẫu khối cảnh báo cho lối ra của `correct_answer`
- `supabase/functions/_shared/signed-urls.ts` — `signMediaPaths`

## Implementation Steps

1. `index.ts` — copy khung của `import-exam/index.ts`: preflight → `asTeacher.auth.getUser()` → `teacherId` → `admin` client → định tuyến. Header comment ghi rõ "đây là lối ra thứ hai của `correct_answer`".
2. `owns-exam.ts` — `ownsExam(admin, examId, teacherId): Promise<boolean>`.
3. `read-exam-action.ts` — 3 query (`exams`, `question_groups` + `questions` join, đếm `exam_attempts`) + `signMediaPaths`. **Không** gọi `assertNoSecretsInPayload`, kèm comment nói vì sao.
4. `upload-media-action.ts` — ngắn.
5. `save-group-action.ts` — validate → rpc → xoá mồ côi → dịch lỗi.
6. `npm run db:stop && npm run db:start` (**không** phải `docker restart` — function MỚI).
7. `docker ps --format '{{.Names}}' | grep edge` → phải có. Rỗng = container chết, `docker start supabase_edge_runtime_examinate`.
8. `docker logs supabase_edge_runtime_examinate` → phải thấy `edit-exam` trong danh sách đang serve.
9. Viết `scripts/verify-edit-exam.ts`, mẫu: `scripts/verify-import-exam-web.ts`.
10. Nối vào `verify:all`, chạy toàn bộ.

## Todo List

- [ ] `index.ts` + khối cảnh báo ở header
- [ ] `owns-exam.ts`
- [ ] `read-exam-action.ts` (+ comment "cố ý KHÔNG assertNoSecrets")
- [ ] `upload-media-action.ts` — path `{examId}/{uuid}-{name}`
- [ ] `save-group-action.ts` — validate lại + dịch TOKEN + xoá mồ côi
- [ ] `db:stop && db:start`, kiểm `docker logs` thấy `edit-exam`
- [ ] `scripts/verify-edit-exam.ts`
- [ ] `package.json`: `verify:edit-exam` → nối vào `verify:all`
- [ ] `npm run verify:all` → 41 suite, exit 0

## Success Criteria

`verify:edit-exam` phải xanh trên:

**Quyền — quan trọng nhất**
- [ ] `read` với JWT của GV KHÁC → 403, body không chứa chuỗi `correct_answer`
- [ ] **ĐỐI CHỨNG:** `read` với JWT của chủ đề → 200, body **CÓ** `correct_answer` và có đúng số group. *(Thiếu đối chứng thì phép grep trên payload rỗng cũng trả 0 và trông y như đã an toàn — HANDOFF §6)*
- [ ] Không có `Authorization` header → 401
- [ ] `upload-media` với `examId` của GV khác → 403
- [ ] `save-group` với `examId` của GV khác → 403

**Cổng đề đang mở**
- [ ] `is_published = true` → `save-group` trả 409, không ghi gì
- [ ] **ĐỐI CHỨNG:** cùng payload, `is_published = false` → 200 và ghi thật

**Path media**
- [ ] `upload-media` với tên file chứa `/` hoặc `..` → 400
- [ ] `save-group` với `image_url` trỏ sang `{examId khác}/…` → 400
- [ ] `upload-media` hai lần cùng tên file → hai path KHÁC nhau (uuid prefix)

**Ghi + chấm lại**
- [ ] Sửa `explanation` → 200, `regraded: 0`, DB đổi đúng
- [ ] Sửa `correct_answer` trên đề có attempt đã nộp → `regraded > 0`, `changed` đúng, điểm trong DB đổi
- [ ] Thay `audio_url` → file cũ **biến khỏi bucket**, file mới còn
- [ ] **ĐỐI CHỨNG:** không đổi media → không file nào bị xoá
- [ ] Part 2 gửi `option_d` có nội dung → 400 (từ `checkOptions`)
- [ ] Gửi thừa/thiếu question id → 400, thông điệp tiếng Việt đọc được

**Harness**
- [ ] Chèn kỳ vọng cố tình sai → suite FAIL, exit ≠ 0
- [ ] Mọi `rows.every(...)` đều kèm `rows.length > 0 &&` (mảng rỗng trả `true` — HANDOFF §6)

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Quên kiểm sở hữu ở một trong ba action | `owns-exam.ts` tách riêng; verify test cả ba action riêng biệt |
| Thêm function mà chỉ `docker restart` → 404, đổ lỗi cho code | Bước 6–8 ghi rõ. Kiểm `docker logs` trước khi nghi code |
| Suite xanh giả vì function trả 503 | Mọi phép thử "không có X" đều kèm đối chứng "có Y" (HANDOFF §2 — đã sập một lần đúng kiểu này) |
| Ai đó thêm `assertNoSecretsInPayload` vào `read` cho "an toàn" | Comment tại chỗ giải thích sự bất đối xứng, giống `result-payload.ts` |

## Security Considerations

- `teacherId` **luôn** từ `auth.getUser()`, không bao giờ từ body. `verify_jwt = true` chặn request không token nhưng KHÔNG nói token thuộc về ai.
- `read` trả `correct_answer` + `explanation` + `transcript` cho `authenticated`. Hợp lệ vì NEVER #1 nói về **học sinh đang làm bài**; GV chủ đề xem được là đúng. Nhưng "chủ đề" là điều kiện, không phải "đã đăng nhập".
- `service_role` key chỉ nằm trong Edge Function secrets (NEVER #7). Không đọc nó ở client.
- Xoá media: chỉ xoá path do RPC trả về, **không** xoá path do client gửi. Client gửi path để xoá là cho phép xoá media của đề khác.

## Next Steps

Phase 03 gọi ba action này. Bàn giao: hình dạng payload `read`, danh sách mã lỗi HTTP + thông điệp tiếng Việt.
