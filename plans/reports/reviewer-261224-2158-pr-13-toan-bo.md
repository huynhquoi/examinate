# Review toàn bộ PR #13 — phân quyền admin / teacher / student

Ngày: 2026-12-24 · Phạm vi: `origin/main...37e4899` (231 file) · Cách làm: 4 lượt review độc lập (database, Edge Function, frontend, tấn công xuyên tầng + quy trình deploy), mỗi phát hiện ở mục A và B đã được đối chiếu lại với code.

## Đã xử lý (2026-12-25)

- A1, A3, A4: sửa `docs/deployment.md` (cấm quay function quản lý về bản cũ khi đã có tài khoản học viên, câu liệt kê đủ 4 chế độ, sao lưu trước đợt 3).
- A2: nhánh `release/phan-quyen-dot-2` (`971879c` = `878b683` + bản vá phiên của frontend); runbook ghim đợt 2 vào nhánh này.
- A5: `set-role` lên giáo viên bắt buộc kèm mật khẩu mới; mật khẩu và phiên cũ bị cắt (có test).
- A6: ba lỗi mất dữ liệu ở trang lớp.
- A7: xoá tài khoản thì `students.created_by` chuyển sang người xoá; `delete-orphan` còn lớp trả 409.
- B1: một phần. `secure_password_change = true` trong config; đo trên Auth local thì cờ này không chặn phiên mới dưới 24 giờ. Cần bật tay thêm "bắt nhập mật khẩu hiện tại" trên dashboard (runbook), CLI chưa có khoá config.
- B2: giáo viên không đổi email, đặt lại mật khẩu hay xoá được học viên đang bị vô hiệu (403 `account_disabled`).
- B3: server tự sinh mật khẩu, trả về một lần; body kèm mật khẩu → 400.
- B4: ghi vào runbook, chưa đưa test phân quyền vào CI.
- B5: `classes.sql` có câu trả lời sai và lượt nghe điền từ; đối chứng đủ 8 RPC.
- Nhóm C: chưa làm.

## Kết luận

Code ở HEAD: không tìm thấy lỗ hổng đọc/ghi trái quyền hay đường leo quyền nào. Chưa nên deploy: runbook có một đường rollback nguy hiểm và đợt 2 ghim vào commit còn lỗi đã biết. Nên sửa nhóm A trước khi merge, nhóm B trước khi deploy đợt 1.

## A. Sửa trước khi merge

**A1. Rollback theo runbook mở quyền quản lý cho mọi tài khoản học viên (nghiêm trọng, chỉ xảy ra khi rollback)**
- Ở đâu: `docs/deployment.md` dòng rollback của "Role và khoá quyền" (~349) và "Tài khoản học viên" (~386): "deploy lại function cũ… tài khoản đã cấp để lại vô hại".
- Vì sao: `score-conversion` và `import-exam` bản `origin/main` chỉ kiểm "đã đăng nhập" rồi dùng `service_role`. Sau đợt 1 học viên đã có tài khoản → học viên gọi thẳng được: ghi đè bảng quy đổi điểm, xin URL upload media, tạo đề hiện cho cả lớp.
- Sửa: ghi rõ khi đã có tài khoản không phải admin thì KHÔNG deploy lại function quản lý bản cũ; chỉ rollback frontend hoặc sửa tiến. Bỏ câu "cùng policy cũ" (policy cũ không kiểm admin, cũng không có SQL).

**A2. Đợt 2 ghim `878b683`, bản đó còn các lỗi đã sửa ở `9c2cb9d`/`f4e5fb3`**
- Ở `878b683`: mất phiên giữa bài → cả app bị thay bằng form đăng nhập, mất đáp án; chưa có `flowType: 'pkce'`; màn kết quả có thể hiện cho người đăng nhập sau; lỗi Auth tạm thời trả 403 thay vì 503.
- Runbook yêu cầu chạy bản này "vài ngày".
- Sửa: tạo nhánh/tag cho đợt 2 = `878b683` + cherry-pick các bản vá phiên (không lấy `24e312c`), hoặc gộp đợt 2 vào đợt 3 và chấp nhận không có giai đoạn chạy song song hai đường đăng nhập.

**A3. Câu đếm "còn em nào chưa có tài khoản" bỏ sót học viên** (`docs/deployment.md` ~382)
- Chỉ nối `practice_attempts` 30 ngày. Em chỉ làm dictation, Luyện tập, ôn từ, hoặc nghỉ quá 30 ngày không được đếm → kết quả 0 giả, sang đợt 2 các em đó bị chặn.
- Sửa: liệt kê mọi học viên không phải staff có `user_id is null`, kèm lần hoạt động gần nhất ở cả 4 bảng.

**A4. Đợt 3 xoá cột/bảng mà không có bước sao lưu**
- Xoá `students.class_label`, `practice_identity_tokens`, `practice_join_failures`. Số lớp lệch sau `db push` thì không còn gì để dựng lại.
- Sửa: thêm `pg_dump` (ít nhất `students`) trước `db push`; ghi rõ đợt 3 chỉ sửa tiến.

**A5. Nâng học viên lên giáo viên giữ nguyên mật khẩu và phiên cũ** (`manage-users/staff-actions.ts` `setRole`)
- Giáo viên A cấp tài khoản học viên cho email của đồng nghiệp B với mật khẩu A biết. Admin tạo giáo viên cho B bị `email_taken`, nên bấm "đổi role". A đăng nhập được với tư cách giáo viên B.
- Hiện chỉ có câu cảnh báo ở giao diện.
- Sửa: nâng role thì server sinh mật khẩu mới (cắt phiên cũ) và trả một lần cho admin.

**A6. Ba lỗi mất dữ liệu ở trang quản lý**
- `student-bulk-import.tsx:129`: dán 30 dòng có 3 dòng sai email, bấm thêm → 3 dòng sai và danh sách lỗi biến mất, báo "Đã thêm 27". Sửa: giữ lại cả dòng bị parser từ chối.
- `student-account-dialog.tsx:78`: nút "Huỷ" vẫn bấm được khi đang lưu → mật khẩu mới đã đổi trên server nhưng không bao giờ hiện, mật khẩu cũ hết dùng. Sửa: khoá nút khi đang lưu; đừng chờ refetch mới hiện mật khẩu (`use-students.ts:49`).
- `routes/teacher/class-detail.tsx:15`: refetch nền lỗi (mạng chập chờn) → cả trang bị thay bằng thông báo lỗi, mất ô dán danh sách và hộp mật khẩu đang mở. Sửa: chỉ thay trang khi chưa có dữ liệu.

**A7. Không xoá được giáo viên cũ từng tạo học viên**
- `students.created_by` là `ON DELETE RESTRICT`. Hạ giáo viên xuống học viên rồi xoá → 500 "Lỗi hệ thống" mãi.
- Sửa: chuyển `created_by` sang admin đang thao tác trước khi xoá, hoặc trả 409 nói rõ lý do.

## B. Nên làm trước khi deploy

- **B1. Tự đổi mật khẩu qua Supabase Auth** (`config.toml` `secure_password_change = false`): ai đang giữ một phiên (máy dùng chung) gọi `PUT /auth/v1/user` là đổi được mật khẩu, không cần mật khẩu cũ; học viên cũng tự đặt được mật khẩu yếu. Trái CLAUDE.md §2 #6. Bật "Secure password change" trên dự án thật + config, thêm vào runbook. Chưa thử thật (thao tác sửa tài khoản); cài đặt trên prod chưa biết.
- **B2. Giáo viên gỡ được lệnh vô hiệu của admin**: `delete-student` rồi `create-student` cùng email. Chặn xoá/đổi tài khoản/đặt lại mật khẩu của hồ sơ đang bị vô hiệu nếu người gọi không phải admin.
- **B3. Server nhận mật khẩu yếu** (`manage-users/input.ts:42`): chỉ kiểm độ dài 8. Giao diện luôn gửi mật khẩu sinh ngẫu nhiên, nhưng gọi thẳng API thì đặt được `12345678`. Tốt nhất: server tự sinh, không nhận mật khẩu từ body.
- **B4. Test phân quyền không chạy trong CI**: CI chỉ chạy `verify:offline`. Gỡ `requireRole` hay nới `can_view_student` vẫn xanh. `verify:all:remote` không có test cổng function nào. Ít nhất ghi rõ trong PR/runbook là phải chạy `verify:all` local trước khi merge.
- **B5. Test không thể fail** (`supabase/tests/classes.sql:112`): fixture không có `practice_answers` nên khẳng định cổng `practice_top_wrong_questions` luôn đúng. Thiếu ca dương cho giáo viên xem học viên lớp mình ở 2 RPC lịch sử.

## C. Nhỏ, ghi nhận

- `set-role` là hai lệnh ghi rời, có khe đua rất hẹp với `move-student`/tạo lớp; nên gom vào một hàm SQL.
- "Hàng staff luôn `class_id` NULL" chỉ được giữ ở code ứng dụng; nâng role bằng SQL mà quên câu thứ ba thì giáo viên lớp cũ vẫn xem được lịch sử.
- `admin_list_students()` không phân trang: quá 1000 học viên là thiếu tên cuối bảng.
- Dò được email có tài khoản hay không: giáo viên qua 409 `email_taken`; người ngoài qua `/auth/v1/otp` (422 với email lạ, đã thử local). Magic link/recovery vì thế cũng là đường đăng nhập thứ ba chưa ghi trong tài liệu. Cần ghi rõ là chấp nhận, hoặc thêm captcha.
- Mất phiên giữa bài nghe: audio vẫn chạy sau lớp đăng nhập (đã biết, để nguyên có chủ ý).
- Đăng nhập Google mất deep link (`redirectTo` = origin); đổi mã PKCE thất bại thì im lặng, `?code=` còn trên URL.
- Chuyển hướng `/teacher/*` và admin trên `/classes` bỏ mất query/hash; `/Teacher/...` viết hoa tự chuyển về chính nó.
- Role chỉ đọc một lần mỗi lần mount: giáo viên bị hạ giữa phiên vẫn thấy khung quản lý (rỗng), lỗi RLS thô khi tạo lớp.
- Mật khẩu một lần nằm trong cache mutation 5 phút; đặt lại hai hàng liên tiếp thì mất một mật khẩu.
- `loadTarget` không kiểm lỗi Auth (trả 404 khi Auth sập); `set-disabled` trả ok cho tài khoản không có `profiles`.
- `is_orphan` gồm cả tài khoản có `students` nhưng thiếu `profiles`, trang Người dùng không xử lý được.
- README mục giáo viên còn liệt kê việc nay chỉ admin làm được.
- Có sẵn từ trước PR: `delete-exam` có thể xoá media rồi mới bị FK chặn xoá đề (`countFor` nuốt lỗi).

## Đã kiểm và đạt

- Cả 18 function dùng `requireRole` hoặc `resolveIdentity`; cổng chạy trước khi đọc body; không còn dấu vết định danh bằng tên.
- Không hàm `public` nào `anon` gọi được; mọi hàm `security definer` có `search_path` rỗng và tự kiểm role. `authenticated` không ghi được `profiles`, `students`; `classes` chỉ ghi cột `name`.
- `can_view_student()` đúng cho 6 ca (admin, giáo viên đúng lớp, khác lớp, học viên, chưa xếp lớp, giáo viên bị vô hiệu).
- Không action nào tạo/hạ/vô hiệu admin; admin không tự nhắm vào mình được.
- Token: khoá anon/rác bị từ chối; Auth sập trả 503, không mở cửa.
- Tài khoản bị vô hiệu, bị hạ, thiếu `profiles`: bị chặn ở request kế tiếp.
- Đổi email: trigger gỡ liên kết Google và phiên trong cùng transaction.
- `user_metadata` không được tin ở đâu.
- TanStack Query không vào bundle học viên; `QueryClient` thay theo tài khoản; role của tài khoản này không áp sang tài khoản khác.
- Mất phiên giữa bài: cùng người thì còn đáp án, người khác thì về `/`.
- Diff và commit message: không email thật, khoá, project ref; không trailer AI.
- Test SQL (11 file) chạy xanh trên local; `verify:student-bundle`, lint, build xanh.

## Chưa kiểm

- Google thật và cài đặt Auth trên prod.
- Tổ hợp frontend + function ở `7030fc9` và `878b683` chưa được chạy thử.
- Không lượt nào lái trình duyệt trong lần review này (focus của lớp phủ, bố cục màn hẹp chỉ đọc code).

## Câu hỏi còn mở

1. Prod đã từng bật đăng ký chưa? Mọi tài khoản Auth có sẵn sẽ thành admin; runbook chỉ dựa vào bước rà tay.
2. Có cần cho xoá hẳn giáo viên cũ không, hay chỉ cần vô hiệu (A7)?
3. Giữ ba đợt deploy (cần nhánh vá cho đợt 2) hay gộp đợt 2 vào đợt 3 (A2)?
4. Supabase có huỷ link recovery/magic đang chờ khi admin đổi email không? Chưa thử.
