/**
 * Các loại lỗi của đường thi. Gom riêng vì UI phải nói KHÁC NHAU cho từng loại.
 *
 * Một `Error` chung chung buộc màn hình hiện đúng một câu cho mọi tình huống, và
 * câu đó sẽ sai với ít nhất một tình huống. Ba trong bốn lỗi dưới đây có điểm
 * chung: bài làm của học sinh KHÔNG mất — nhưng nếu UI nói "kiểm tra kết nối rồi
 * thử lại" thì học sinh sẽ tưởng ngược lại, và đó là thiệt hại thật.
 */

/** Token sai / hết hạn / đề chưa publish. Phân biệt với sự cố mạng. */
export class InvalidTokenError extends Error {}

/**
 * Payload không đúng hình dạng đã hẹn.
 *
 * `as StartAttemptResult` là một lời KHẲNG ĐỊNH, không phải một phép kiểm — nó bị
 * xoá sạch lúc compile. Nếu server đổi tên field, hoặc một proxy trả về JSON hợp
 * lệ nhưng thiếu `questions`, thì `res.json()` vẫn parse thành công, type assertion
 * vẫn "đúng", và cái nổ là `session.questions.filter(...)` — **trong lúc render**,
 * tức là trang trắng (xem `ErrorBoundary`).
 *
 * Ném lỗi này biến lỗi-lúc-render thành lỗi-lúc-fetch, và lỗi lúc fetch đã có sẵn
 * đường xử lý tử tế trong `take-exam.tsx`.
 */
export class MalformedPayloadError extends Error {}

/**
 * Lượt thi đã được chốt ở nơi khác — snapshot vừa gửi bị server BỎ.
 *
 * Vì sao phải là lỗi chứ không phải kết quả thành công: `sync-answers` trả HTTP
 * **200** cho trường hợp này (với client thì "đã nộp" là kết cục hợp lệ, không có
 * gì để thử lại). Nếu client chỉ nhìn `res.ok` thì nó sẽ coi là đã lưu, gọi
 * `markSynced`, tắt cờ dirty, và hiện "Đã lưu HH:MM" — trong khi đáp án học sinh
 * vừa chọn đã bị bỏ. Đó là mất bài ÂM THẦM kèm một dòng UI nói dối, đúng thứ cơ
 * chế của §7 tồn tại để tránh.
 *
 * Đường tới trạng thái này: cron auto-grade chốt một attempt quá hạn, hoặc học
 * sinh nộp ở tab/máy khác trong khi tab này còn mở.
 */
export class AttemptFinalizedError extends Error {}

/**
 * GV chưa nạp bảng quy đổi `score_conversion`.
 *
 * Bài làm ĐÃ an toàn trên server — chỉ việc quy đổi ra điểm là chưa làm được, và
 * cron sẽ tự chấm trong 5 phút sau khi GV nạp CSV. Phải là lỗi RIÊNG để UI nói
 * đúng chuyện đó thay vì "kiểm tra kết nối rồi thử lại" (thử lại vô ích, và câu
 * đó làm học sinh tưởng mình mất bài).
 */
export class ScoreTableMissingError extends Error {}
