/**
 * Lỗi payload dùng chung cho mọi đường `fetch` thuần tới Edge Function (luyện tập,
 * lịch sử, luyện nghe điền từ).
 *
 * `as SomeType` là một lời KHẲNG ĐỊNH, không phải một phép kiểm — nó bị xoá sạch lúc
 * compile. Nếu server đổi tên field, hoặc một proxy trả về JSON hợp lệ nhưng thiếu
 * field mong đợi, thì `res.json()` vẫn parse thành công, type assertion vẫn "đúng",
 * và cái nổ là truy cập field đó — **trong lúc render**, tức là trang trắng (xem
 * `ErrorBoundary`).
 *
 * Ném lỗi này biến lỗi-lúc-render thành lỗi-lúc-fetch, và lỗi lúc fetch đã có sẵn
 * đường xử lý tử tế ở nơi gọi.
 */
export class MalformedPayloadError extends Error {}
