# Phase 03 — Client: API + trạng thái sửa

**Ưu tiên:** Trung bình · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 02

Tầng dữ liệu cho trang sửa đề: gọi 3 action, theo dõi nhóm nào đang bẩn, đo độ dài audio.

## Context

- [plan.md](plan.md) · [phase 02](phase-02-edge-function-edit-exam.md)
- Mẫu để bắt chước: `src/features/teacher/import/import-api.ts` + `use-exam-import.ts` — cùng hình dạng (gọi function có JWT, upload media, báo lỗi tiếng Việt)
- Dùng lại nguyên: `src/features/teacher/import/measure-audio.ts` (`measureAudioSeconds`), `media-bucket.ts` (`BUCKET`), `src/features/teacher/unwrap-function-response.ts`
- TanStack Query **được phép** ở đây — nằm trong subtree `/teacher` (CLAUDE.md §7)

## Key Insights

**Trạng thái bẩn là logic thuần, tách ra file riêng.**
"Nhóm này có gì đổi so với lúc tải về không" là so sánh hai object — không cần React, không cần mạng. Tách thành `group-dirty-state.ts` thì phase 05 unit-test được offline, không cần dựng DB.

**Đo audio bằng browser, làm tròn LÊN.** `measureAudioSeconds` đã có, cùng phép làm tròn với `ffprobe` của CLI. Đừng viết bản thứ hai.

**Thứ tự upload là bất biến, không phải chi tiết.**
`upload-media` → PUT file lên Storage → đưa path mới vào payload → `save-group`. Server xoá file cũ sau khi commit. Client **không bao giờ** gọi xoá — nó không có quyền và không nên có.

**React StrictMode: đừng ghép ref "chạy một lần" với cờ `alive` huỷ ở cleanup.**
Đã làm treo màn hình `take-exam.tsx` một lần, và typecheck + toàn bộ unit test đều xanh (HANDOFF §2). Ở đây dùng `useQuery` của TanStack Query nên không dính — nhưng nếu có effect thủ công nào thì nhớ.

**`{ count: 'exact', head: true }` → số đếm ở `count`, KHÔNG ở `data`.** `data` luôn `null`.

## Requirements

### `edit-types.ts`

Type khớp payload phase 02. `EditableGroup`, `EditableQuestion`, `ExamEditPayload`, `AttemptCounts`, `SaveGroupResult`.

Tách riêng khỏi `exam-types.ts` của trang thi: trang thi **không được** có `correct_answer` trong type, trang này thì có. Trộn hai bộ type là mở đường cho một `import` nhầm chỗ.

### `group-dirty-state.ts` — thuần, không React

```ts
export function isGroupDirty(original: EditableGroup, draft: EditableGroup): boolean
export function changedQuestionIds(original: EditableGroup, draft: EditableGroup): string[]
export function answerChanged(original: EditableGroup, draft: EditableGroup): boolean
```

- So sánh sâu `passages` (array) và `transcript` (nullable, `''` vs `null` phải coi là **khác**? → chuẩn hoá `''` → `null` TRƯỚC khi so, và cũng chuẩn hoá trước khi gửi. Không chuẩn hoá thì gõ vào rồi xoá đi cũng thành "bẩn")
- `answerChanged` để hiện cảnh báo "sẽ chấm lại N bài" TRƯỚC khi bấm lưu

### `edit-api.ts`

```ts
fetchExamForEdit(examId: string): Promise<ExamEditPayload>
requestMediaUpload(examId, fileNames: string[]): Promise<{ name, path, token }[]>
uploadMediaFile(path, token, file: File): Promise<void>
saveGroup(examId, group, questions): Promise<SaveGroupResult>
```

- Mọi lời gọi kèm `Authorization: Bearer <access_token>` từ session Supabase
- Lỗi → ném `Error` với thông điệp tiếng Việt mà server đã trả. Không nuốt lỗi, không thay bằng thông điệp chung
- 409 (đề đang mở) ném type riêng `ExamPublishedError` → UI hiện đúng banner thay vì toast đỏ chung chung

### `use-exam-editor.ts`

- `useQuery` tải đề (`staleTime` mặc định 30s của provider là đủ)
- Giữ `drafts: Map<groupId, EditableGroup>` — chỉ nhóm đã chạm mới có entry
- `useMutation` lưu một nhóm → thành công thì cập nhật cache `original` cho nhóm đó và xoá entry khỏi `drafts`
- `dirtyGroupIds: string[]` cho `beforeunload` guard
- Trả `{ payload, drafts, setGroupDraft, saveGroup, dirtyGroupIds, isPending, error }`

**`beforeunload` khi còn nhóm chưa lưu.** Chỉ `event.preventDefault()` — không `sendBeacon`. Đây là trang GV, không phải trang thi; mất một nhóm chưa lưu là phiền, không phải mất bài.

## Architecture

```
use-exam-editor.ts  (React + TanStack Query)
   ├── edit-api.ts          fetch, ném Error tiếng Việt
   ├── group-dirty-state.ts thuần — phase 05 unit-test file này
   ├── measure-audio.ts     DÙNG LẠI từ import/
   └── edit-types.ts
```

Luồng thay media:
```
chọn file → measureAudioSeconds (nếu audio) → requestMediaUpload → uploadMediaFile
   → path mới vào draft → (GV bấm Lưu) → saveGroup → server xoá file cũ
```

Upload xong mà GV **không** bấm Lưu → file mới thành mồ côi trong bucket. Chấp nhận: vài trăm KB, và cách duy nhất để tránh là upload lúc bấm Lưu (làm nút Lưu treo vài giây). Ghi rõ ở comment.

## Related Code Files

**Tạo:**
- `src/features/teacher/edit/edit-types.ts`
- `src/features/teacher/edit/edit-api.ts`
- `src/features/teacher/edit/group-dirty-state.ts`
- `src/features/teacher/edit/use-exam-editor.ts`

**Đọc để tham chiếu (KHÔNG sửa):**
- `src/features/teacher/import/import-api.ts` — mẫu gọi function có JWT + upload
- `src/features/teacher/import/use-exam-import.ts` — mẫu quản lý state nhiều bước
- `src/features/teacher/import/measure-audio.ts` — dùng lại
- `src/features/teacher/unwrap-function-response.ts` — dùng lại

## Implementation Steps

1. `edit-types.ts` — khớp đúng payload phase 02.
2. `group-dirty-state.ts` — thuần, không import React. Chuẩn hoá `''` → `null` trước mọi phép so.
3. `edit-api.ts` — 4 hàm. `ExamPublishedError` cho 409.
4. `use-exam-editor.ts` — query + drafts + mutation + `beforeunload`.
5. `npm run typecheck` sau mỗi file.

## Todo List

- [ ] `edit-types.ts`
- [ ] `group-dirty-state.ts` (thuần, không React)
- [ ] `edit-api.ts` + `ExamPublishedError`
- [ ] `use-exam-editor.ts` + `beforeunload` guard
- [ ] `npm run typecheck` xanh
- [ ] `npm run lint` xanh

## Success Criteria

- [ ] `npm run typecheck` xanh
- [ ] `group-dirty-state.ts` không import React (grep được)
- [ ] Type của trang này KHÔNG rò vào `src/features/exam/` (trang thi) — grep `correct_answer` trong `src/features/exam/` vẫn rỗng
- [ ] Sửa một ô rồi hoàn tác về đúng giá trị cũ → `isGroupDirty` trả `false`
- [ ] Gõ vào `transcript` rồi xoá sạch → `isGroupDirty` trả `false` (chuẩn hoá `''` → `null`)
- [ ] `answerChanged` đúng khi đổi `correct_answer`, sai khi chỉ đổi `explanation`

*(Các case trên được kiểm bằng suite ở phase 05 — phase này chỉ cần typecheck xanh.)*

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| `''` vs `null` làm nhóm luôn "bẩn" | Chuẩn hoá ở một chỗ trong `group-dirty-state.ts`, và dùng cùng hàm đó lúc gửi |
| File upload mồ côi khi GV không bấm Lưu | Chấp nhận, ghi rõ ở comment. Vài trăm KB |
| `correct_answer` rò sang bundle trang thi | Type tách riêng thư mục; `verify:student-bundle` ở phase 05 kiểm bundle thật |

## Security Considerations

- Không lưu `correct_answer` vào `localStorage`. Trang này không có lý do gì để lưu gì cả — GV có mạng, không như HS thi tại nhà.
- Access token lấy từ session Supabase mỗi lần gọi, không cache vào biến module.

## Next Steps

Phase 04 dựng UI trên hook này.
