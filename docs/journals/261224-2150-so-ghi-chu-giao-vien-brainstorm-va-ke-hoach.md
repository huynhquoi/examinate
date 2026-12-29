# Sổ ghi chú giáo viên — brainstorm và kế hoạch

2026-12-24

- Yêu cầu: thêm sổ ghi chú vào bộ công cụ giáo viên, hiện bên phải, lưu theo từng câu.
- Chốt: lưu server, chỉ người viết đọc, có định dạng (Tiptap, lưu JSON), tab "Sổ" theo đề đang mở, bảng RLS ghi thẳng như `classes`, khung rộng cố định.
- Lý do bỏ function riêng: dữ liệu chỉ là ghi chú của chính người viết; số câu/part do trigger điền nên không cần đọc `questions` từ client.
- Phát hiện khi đọc code: bộ công cụ giáo viên chỉ có ở màn Luyện tập, nét vẽ không lưu và tính toạ độ theo khung nhóm câu, nên mở sổ sẽ làm lệch nét vẽ → xoá nét vẽ khi mở/đóng sổ.
- Kế hoạch: `plans/261224-2150-so-ghi-chu-cong-cu-giao-vien/` (3 phase, khoảng 14h), chờ PR #13 merge.
- Chưa code gì.
