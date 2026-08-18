# Brainstorm: Shell gốc `/` + tính năng luyện nghe đục lỗ (`/dictation`)

**Vai trò:** CTO lens (mặc định) · **Level:** medium

## Commission

Hai việc gộp lại vì cùng chạm route gốc:

1. **Tái cấu trúc route gốc:** `/` hiện redirect thẳng (`src/app.tsx:73`). Đổi thành trang chủ học sinh
   thật: identity gate (nhập tên) → sidebar chọn chế độ luyện tập → route con.
2. **Tính năng mới:** `/dictation` — luyện nghe đục lỗ (cloze/dictation). Hiện transcript của 1 group
   Part 3/4, đục vài từ ngẫu nhiên, học sinh vừa nghe vừa điền, bấm "check" so khớp khoan dung.

Hai route (`/practice`, `/dictation`) NGANG CẤP dưới cùng shell — mở đường thêm chế độ luyện tập khác
sau này.

## Phát hiện quan trọng khi đọc code

**`assertNoSecretsInPayload` (`supabase/functions/_shared/assert-no-secrets.ts`) chặn cứng key
`transcript`** — cùng nhóm `correct_answer`/`explanation`/`answer_key`. `practice-start` gọi hàm này
trên toàn bộ payload trước khi trả về (`practice-start/index.ts:171`). Nghĩa là phương án ban đầu
("thêm field `transcript` vào response `practice-start`") sẽ **crash 500 ngay lập tức** — đây là lưới
an toàn có chủ đích của hệ thống, không phải chỗ hở. Bất kỳ thiết kế nào cũng phải tôn trọng lưới này,
không được nới nó ra để nhét transcript qua.

**Tiền lệ tốt có sẵn:** `TeacherShell` + `RequireAuth` (`src/routes/teacher/teacher-shell.tsx`,
`src/features/teacher/require-auth.tsx`) đã dùng đúng pattern layout-route + `<Outlet/>` + guard
component. Shell học sinh mới nên mirror pattern này thay vì phát minh cách khác.

## Paths examined & quyết định

### 1. Đưa transcript về client

| Phương án | Trade-off |
|---|---|
| **Edge Function mới, tách riêng ✅ CHỌN** | Không đụng `fetchExamForClient`/`assertNoSecretsInPayload`. Tự kiểm `practice_enabled` + lọc part 3/4, chỉ đọc `question_groups` (transcript + audio) — KHÔNG đọc bảng `questions` nên không có bề mặt lộ đáp án nào cả. An toàn nhất, không làm yếu lưới dùng chung cho luồng thi thật. |
| Thêm nhánh action riêng trong `practice-start` | Đụng file đã hardened cho luồng thi thật — rủi ro lệch/sai sau này. |
| Nới `assertNoSecretsInPayload` với allowlist | Làm yếu lưới an toàn dùng chung, dễ bị lạm dụng ở chỗ khác về sau. |

**Quyết định:** Edge Function mới (tên đề xuất: `dictation-start`), stateless, không ghi DB, không tạo
attempt. Input: `identityToken` + `examId`. Output: exam có `practice_enabled=true` → danh sách group
Part 3/4 có transcript, kèm audio path đã ký (signed URL). Không cần `practice-hub` riêng cho tính
năng này — hub luyện tập chính (`/practice`) đã liệt kê đề nào bật `practice_enabled`; `/dictation` có
thể tái dùng danh sách đề đó (gọi lại `practiceHub` hiện có) rồi chỉ gọi `dictation-start` khi học sinh
chọn 1 đề cụ thể.

### 2. Đơn vị luyện tập

**Chọn:** theo từng GROUP riêng lẻ. Vào `/dictation` → chọn đề → thấy danh sách group Part 3/4 dạng
thẻ (Đoạn hội thoại 1, 2, 3...) → bấm vào 1 group để luyện transcript đoạn đó. Không nối tiếp cả Part
(đơn giản hơn, đúng nhịp "nghe rồi điền" từng đoạn ngắn).

### 3. Mật độ đục lỗ

**Chọn:** tự động ~15-20% số từ mỗi câu, loại trừ từ ngắn/stopword (mạo từ, giới từ, be-verb ≤2 ký
tự...), tối thiểu 1 từ/câu. Thuật toán chạy client-side lúc render, không cần lưu vị trí blank nào.

### 4. Audio

Đã chốt từ trước (không brainstorm lại): native `<audio controls>`, cho tua/dừng/nghe lại, phát riêng
từng group — viết component MỚI, không tái dùng `useSequentialAudio`/`useListeningPlayback` (hai cái
đó được thiết kế cố ý cho luồng KHÔNG cho tua, không khớp mục đích ngược lại của dictation).

### 5. Kiến trúc shell / route gốc

**Chọn:** nested route + `<Outlet/>`, mirror đúng pattern `TeacherShell`/`RequireAuth`:
- `RequireIdentity` (mới, ở `src/features/practice/`) — mirror `RequireAuth`: tách phần "đảm bảo có
  identity token" ra khỏi `use-practice-identity.ts` (hook đó đang gắn chặt với việc gọi `practiceHub`
  ngay sau khi có token — không hợp làm gate dùng chung).
- `PracticeShell` (mới, ở `src/routes/`) — mirror `TeacherShell`: sidebar (không phải top nav, theo
  yêu cầu ban đầu) với 2 mục "Luyện tập thi" (`/practice`) và "Luyện nghe điền từ" (`/dictation`),
  render `<Outlet/>`.
- `app.tsx`: đổi route `/` từ `<Navigate>` sang layout route bọc `RequireIdentity` + `PracticeShell`,
  con là `/`  (màn chọn mode / hoặc redirect vào `/practice` mặc định), `/practice`, `/practice/:examId`,
  `/dictation`, `/dictation/:examId`.
- `/practice` (và các URL con) vẫn tự đứng được một mình nếu bookmark thẳng — layout route bọc MỌI
  path khớp bên dưới nó bất kể URL vào từ đâu, giống `/teacher/students` đã hoạt động vậy với
  `RequireAuth` hiện tại. Không cần xử lý đặc biệt gì thêm.

### 6. Đặt tên

Route: `/dictation`. Nhãn sidebar: "Luyện nghe điền từ".

## Việc cần plan làm rõ (để lại cho `/tkm:create-plan`, không phải brainstorm)

- Cấu trúc file cụ thể cho `dictation-start` Edge Function (theo khuôn `_shared/` hiện có).
- Type mới cho payload dictation (không tái dùng `PracticeGroup`/`PracticeQuestion` vì shape khác hẳn
  — không có `questions`, có `transcript`).
- Component/hook cho audio single-group (giới hạn 200 dòng/file).
- Thuật toán bốc từ cụ thể (danh sách stopword, regex tách từ tiếng Anh có dấu câu).
- Chi tiết UI: form nhập ô trống inline trong transcript (span đổi thành input), nút "check" per-blank
  hay 1 nút check-tất-cả-cuối-đoạn.

## What to watch (rủi ro)

- **Đừng để `dictation-start` vô tình đọc bảng `questions`** — chỉ cần `question_groups.transcript` +
  `audio_url`/`audio_duration_seconds`. Thêm 1 dòng comment giải thích tại sao file này KHÔNG gọi
  `assertNoSecretsInPayload` (để phiên sau không tưởng là thiếu sót rồi thêm vào, gây crash).
  Ghi rõ luôn ở CLAUDE.md/comment: transcript lộ trong `/dictation` là chủ đích, không phải NEVER #1
  bị phá — NEVER #1 vẫn chỉ về `correct_answer`/`explanation`, và function này không đọc gì cả.
- Đề tắt `practice_enabled` phải KHÔNG lộ transcript qua `dictation-start` — check cờ này ngay trong
  function, giống `practice-start` không tự kiểm `practice_enabled` (để RPC/nguồn dữ liệu kiểm một
  nơi duy nhất) — cân nhắc query trực tiếp `exams.practice_enabled` trong function mới vì không có RPC
  nào tương đương `practice_start_attempt` để nhờ kiểm hộ (function này không tạo attempt).
- Sau khi tách `RequireIdentity` khỏi `use-practice-identity.ts`, đảm bảo `/practice` vẫn hoạt động y
  hệt hiện tại (không đổi hành vi identify/hub loading) — chỉ tái cấu trúc, không đổi logic.

## Đo thành công

- `/` hiện identity gate rồi sidebar, KHÔNG còn redirect thẳng.
- `/practice` bookmark thẳng vẫn chạy đúng như cũ, không bắt buộc qua `/` trước.
- `/dictation`: chọn đề → chọn group Part 3/4 → nghe (tua/dừng/nghe lại được) → điền từ vào chỗ trống
  → bấm check → thấy đúng/sai từng ô, không round-trip server nào ngoài `dictation-start`.
- DevTools Network lúc luyện `/dictation`: không thấy `correct_answer`/`explanation` ở bất kỳ đâu (kể
  cả trong payload `dictation-start`, vì function đó không đọc bảng `questions`).

## What's next

Chuyển sang `/tkm:create-plan` với bản tóm tắt này làm context — lập phase file chi tiết (schema
type, Edge Function, component/hook, shell refactor) rồi hydrate task.

## Unresolved

- Không có — 4 quyết định mở đều đã chốt (đều chọn phương án Recommended).
