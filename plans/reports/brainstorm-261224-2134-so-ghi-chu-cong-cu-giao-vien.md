# Brainstorm: sổ ghi chú trong công cụ giáo viên

Ngày: 2026-12-24 · Trạng thái: đã chốt thiết kế, chưa code

## Yêu cầu

Giáo viên bấm nút mở sổ trong bộ công cụ giáo viên, sổ hiện bên phải, đề thu lại bên trái. Mỗi câu một ghi chú, lưu lại để lần sau mở vẫn còn. Mẫu tham khảo: khung "Ghi chú" có hai tab "Ghi chú" / "Sổ", dòng ngữ cảnh "Part 5 · Câu 104", thanh định dạng.

## Hiện trạng code

- Bộ công cụ giáo viên chỉ gắn ở màn Luyện tập (`src/features/practice/components/study-session-view.tsx`), tải riêng khi giáo viên bật (`annotation-toolkit.tsx`), chỉ hiện với role admin/teacher (`use-teacher-toolkit-available.ts`).
- Nét vẽ không lưu ở đâu, đổi nhóm câu là xoá. Toạ độ nét vẽ tính theo khung chứa nhóm câu.
- Màn Luyện tập hiện từng nhóm câu: 1 câu (Part 1, 2, 5) hoặc 3–4 câu trở lên (Part 3, 4, 6, 7).
- Phía học viên cấm TanStack Query; bảng `questions` cấm client đọc thẳng.

## Quyết định đã chốt

| Điểm | Chốt |
|------|------|
| Nơi lưu | Server |
| Ai thấy | Chỉ người viết (sổ riêng từng giáo viên/admin) |
| Định dạng | Đậm, nghiêng, gạch chân, danh sách chấm, danh sách số, tô màu; phím tắt Ctrl+B/I/U |
| Tab "Sổ" | Liệt kê ghi chú của đề đang mở |
| Đường lưu | Bảng có RLS, client ghi thẳng (như `classes`), không thêm function |
| Khung sổ | Rộng cố định bên phải, có nút đóng; màn hẹp thì phủ lên trên |

## Các hướng đã cân nhắc

**Đường lưu**
- Bảng RLS ghi thẳng (chọn): 1 migration, không function. Đổi lại là thêm một bề mặt client ghi thẳng, cần test quyền kỹ.
- Bảng khoá kín + function riêng (như sổ từ): chặt nhất, thêm khoảng 5 file và một function phải deploy. Không chọn vì dữ liệu chỉ là ghi chú của chính người viết.
- Lưu trên máy: nhanh nhất, mất khi đổi máy. Không chọn vì giáo viên soạn ở nhà, dạy ở lớp.

**Ô soạn thảo**
- Tiptap, lưu dạng JSON (chọn): định dạng ổn định, không lưu HTML nên không phải lọc HTML. Nặng thêm khoảng 100 KB, nằm trong phần chỉ giáo viên tải.
- `contentEditable` + `execCommand`: không thêm thư viện, nhưng API đã bị bỏ, kết quả HTML khác nhau giữa trình duyệt và phải lọc.
- Chỉ chữ thường: ít việc nhất, không đạt yêu cầu định dạng.

## Thiết kế

**Database** — bảng `teacher_question_notes`
- `user_id` → `auth.users` (cascade), `question_id` → `questions` (cascade), khoá chính `(user_id, question_id)`.
- `exam_id`, `part`, `question_no`: trigger tự điền từ `questions`/`question_groups`, client gửi gì cũng bị ghi đè. Nhờ vậy tab "Sổ" không cần đọc bảng `questions`.
- `content jsonb` (tài liệu Tiptap), CHECK kích thước ≤ 20 KB; `updated_at`.
- RLS: select/insert/update/delete khi `user_id = auth.uid()` và `app_role()` là admin hoặc teacher. Học viên không có quyền nào. `user_id` mặc định `auth.uid()`, policy `with check` chặn ghi hộ người khác.
- Giáo viên bị hạ xuống học viên: ghi chú còn trong bảng nhưng không đọc được; được nâng lại thì thấy lại.

**Giao diện**
- Thanh công cụ giáo viên thêm nút "Sổ ghi chú". Bấm thì khung sổ hiện bên phải, rộng khoảng 1/3; dưới `lg` thì phủ lên trên.
- Tab "Ghi chú": dòng ngữ cảnh "Part N · Câu M". Nhóm nhiều câu thì có hàng nút chọn câu (Câu 32 · 33 · 34), mặc định câu đầu của nhóm. Câu đã có ghi chú thì nút có dấu chấm.
- Tab "Sổ": danh sách ghi chú của đề, sắp theo số câu, mỗi dòng có trích đoạn chữ. Bấm vào thì mở ghi chú đó để đọc và sửa ngay trong sổ; không nhảy đề sang câu khác (phiên Luyện tập đi tuần tự).
- Tự lưu: chờ 800 ms sau lần gõ cuối, và lưu ngay khi đổi câu, đổi tab, đóng sổ. Hiện "Đang lưu… / Đã lưu / Lưu lỗi, thử lại". Xoá hết chữ thì xoá hàng.
- Mở hoặc đóng sổ lúc đang có nét vẽ: đề co lại làm nét vẽ lệch, nên xoá nét vẽ của nhóm đó kèm một dòng báo.
- Sổ và Tiptap nằm trong phần tải riêng, chỉ tải khi giáo viên mở sổ. State là React state thuần, gọi supabase-js trực tiếp, không TanStack Query.

**Bỏ khỏi bản đầu**: bộ đếm "50/50", nút ghim, tay nắm kéo đổi độ rộng, nút thông tin và "…" trên thanh định dạng, sổ ở các màn khác (Thi thử, xem lại, lịch sử), sổ gộp mọi đề.

## Cần để ý

- Bề mặt ghi thẳng mới: test SQL cho RLS (học viên không đọc không ghi, giáo viên A không thấy của B, không ghi hộ `user_id` khác, trigger ghi đè `exam_id`/`question_no`), thêm vào `verify:all`.
- `verify:student-bundle` phải vẫn xanh: Tiptap không được lọt vào bundle học viên.
- Mất mạng lúc đang gõ: giữ nội dung trong ô, báo lỗi, cho lưu lại; không chặn rời trang (ghi chú không phải bài làm).
- Xoá đề thì ghi chú mất theo (cascade qua `questions`). Chấp nhận.
- CLAUDE.md §4 cần thêm bảng mới; `docs/deployment.md` thêm một dòng `db push`.

## Đo thành công

- Giáo viên viết ghi chú câu 104, tải lại trang hoặc đăng nhập máy khác vẫn thấy đúng định dạng.
- Tài khoản học viên: không thấy nút, gọi thẳng bảng trả rỗng/bị từ chối.
- Giáo viên khác không thấy ghi chú đó.
- Bundle học viên không tăng vì Tiptap.

## Bước tiếp

Lập kế hoạch chi tiết, làm trên nhánh mới sau khi PR #13 được merge (hoặc tách nhánh từ nhánh đó).

## Câu hỏi còn mở

- Làm trên nhánh mới từ `main` sau khi merge PR #13, hay tách từ nhánh phân quyền ngay bây giờ?
