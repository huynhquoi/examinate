# Kiểm thử đợt cuối: Tổng quan admin (nhánh feat/toi-uu-ui-admin)

Phạm vi: code chưa commit. Chạy trên local Supabase + vite localhost:5173. Không db:reset, không stash, không script :remote, không deploy, không commit. Không sửa code app.

## 1. Số lần chạy

| Nhóm | Kết quả |
|---|---|
| `verify:all` + eslint + build (runall) | 83/83 exit 0, 0 fail (SQL test chạy 3 lane song song, hàm chạy tuần tự) |
| Layout (`ov.mts layout`) | exit 0, fails 0: 375/768/1280 px × sáng/tối × 7/30 ngày, không tràn ngang, không lỗi console |
| Focus (`ov.mts focus`) | exit 0, fails 0: focus về nút mở hộp thoại, thanh hàng loạt 375/1280 gọn |
| Failure state (`ovfail`) | exit 0 (chạy lại riêng) |
| SQL `admin-learning-activity.sql` (test:admin-activity) | 25 PASS |
| test:admin-overview | 48/48 PASS |

Không có lỗi. Không phải chạy lại vì nhiễu song song.

Thời gian: tổng các lệnh ~261 s khi chạy song song. Chậm nhất: build 22,6 s, verify:delete-exam 17,1 s, verify:exam-import 10,7 s, verify:student-bundle 10,5 s.

Cảnh báo: eslint 4 warning, 0 error, ở `src/components/app-shell/breadcrumb-label-context.tsx` (react-refresh/only-export-components). Build có cảnh báo chunk size (không chặn).

## 2. Lỗi hiển thị khi admin_overview hỏng

Đã đo bằng probe riêng (ép RPC `admin_overview` trả 500, chờ 15 s):
- Request tới RPC: 3 lần, rồi dừng. Retry đã hết.
- Thẻ "Cần xử lý" hiện `role="alert"` với nội dung thô của server: "permission denied for function admin_overview" (tiếng Anh, không thân thiện).
- Chuỗi dự phòng tiếng Việt ("Không tải được việc cần xử lý.") KHÔNG bao giờ hiện: hook `use-admin-overview.ts` luôn `throw new Error(...)`, nên `ErrorNote` dùng `error.message`, còn `fallback` là code chết.
- Các thẻ khác vẫn hiện số riêng (cô lập lỗi đạt): "Bài thi đã nộp 3" vẫn đúng khi overview hỏng.
- Kết luận: admin CÓ thấy thông báo lỗi, nhưng là chuỗi thô của server.
- Lưu ý: check `ovfail` ghi "lỗi hiện: 0" vì tìm đúng chuỗi dự phòng tiếng Việt, nên kết quả đó là false negative của check, không phải của UI.

Chế độ `old-db` (RPC không có `classesWithStudents`): UI hiện "0 có học viên | 2 chưa có học viên" khi thiếu trường. Con số 0 là giá trị bịa khi thiếu dữ liệu, dễ gây hiểu nhầm. Nên hiện "—".

## 3. Độ phủ theo AC (đánh giá bằng assertion, không có số % line/branch)

Không có bước coverage nào trong `verify:all`, nên không có số % line/branch. Đánh giá theo assertion:

- **AC1 (quyền RPC): đạt.** Admin OK. Giáo viên (kể cả lớp của mình), học viên, admin bị vô hiệu: 42501. Anon: insufficient_privilege. Thiếu: không kiểm payload có lộ nội dung câu hỏi/đáp án hay không.
- **AC2 (đếm theo ngày VN): đạt một phần.** Có kiểm ranh 00:00 và 23:59:59 giờ VN (chỉ cho exam), cửa sổ 7/30 ngày, một phiên = 1 ngày, ôn từ 30 lần = 1, bỏ lượt GV ở mọi lớp (exam/study/vocab). Thiếu: lọc lớp cho study/vocab/dictation (chỉ exam được kiểm), bỏ lượt GV cho dictation, bỏ lượt admin (không seed dữ liệu cho admin), "ngày trống = 0" không assert rõ.
- **AC3 (phạm vi bộ lọc): thiếu.** Chỉ kiểm KPI = tổng biểu đồ dưới lọc lớp. Không kiểm "Cần xử lý" và thẻ Học viên/Lớp luôn toàn hệ thống khi có lọc.
- **AC4 (biểu đồ): một phần.** Có kiểm tổng bảng số = KPI. Không kiểm cột nhóm/chồng, chú giải, hay bảng cho trình đọc màn hình.
- **AC5 (tỷ lệ theo Part): một phần.** Kiểm phần trăm Part 5/6/7 (80/63/41). Thiếu: ngưỡng "Chưa đủ dữ liệu" dưới 20 câu (chỉ kiểm trạng thái lớp trống), ngưỡng màu, và kiểm chứng dữ liệu Luyện tập không lọt vào tỷ lệ.
- **AC6 (layout, lỗi cô lập): đạt.**
- **AC7 (tên menu/breadcrumb): đạt** (menu names PASS).
- **AC8 (thanh hàng loạt, focus): đạt.**
- **AC9 (bundle học viên không có TanStack/recharts): đạt** (verify:student-bundle, verify:client-key PASS).
- **AC10 (tương thích DB cũ/mới): chưa đạt.** Chỉ có mock RPC cũ ở phía frontend. Chưa chạy "DB mới + frontend cũ". Chưa có kiểm migration tương thích.

## 4. Vấn đề cần xử lý (không sửa, chỉ báo)

1. Chuỗi lỗi thô tiếng Anh từ server hiện cho admin, còn chuỗi "Không tải được…" là code chết. Gợi ý: hiện chuỗi tiếng Việt cố định, còn chi tiết kỹ thuật đưa vào tooltip hoặc log.
2. Chế độ thiếu trường `classesWithStudents` hiện "0" thay vì "—".
3. Thiếu test AC3, AC5 (ngưỡng), AC10.

## Unresolved

- Dictation tính theo lượt nộp hay theo đoạn duy nhất? Test có nhãn "đếm từng đoạn" nhưng thực tế đếm lượt (2 lượt cùng đoạn = 2). AC2 không quy định.
- Có cần kiểm bỏ lượt admin không, khi dữ liệu seed chưa có hoạt động của admin?

**Status:** DONE_WITH_CONCERNS
**Summary:** 83/83 run pass, layout và focus 0 fail, SQL test 25/25, admin_overview 48/48. Lỗi RPC hiện cho admin qua `role="alert"` nhưng là chuỗi thô của server, còn chuỗi tiếng Việt không bao giờ hiện. AC3, AC5 (ngưỡng), AC10 còn thiếu kiểm.
**Concerns/Blockers:** Chuỗi lỗi thô và chế độ thiếu trường hiện "0" (mục 4). Không có số coverage % vì không có bước coverage.
