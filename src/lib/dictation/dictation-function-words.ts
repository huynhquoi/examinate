/**
 * Hư từ KHÔNG BAO GIỜ đục khi hệ thống tự đục transcript (`blank-transcript.ts`) —
 * LIB THUẦN, dùng chung Deno (`dictation-start`/`dictation-submit`) + Vite (trang GV hiện
 * gợi ý) + Node (`scripts/verify-dictation-blanks.ts`). Không import gì.
 *
 * Yêu cầu GV (2026-09-29): ưu tiên đục danh từ/động từ, KHÔNG đục đại từ/từ sở hữu
 * (he, she, they, their…). Không có POS tagger (thêm thư viện NLP phải chạy được cả
 * Deno lẫn Vite, nặng, vẫn sai ~10%) — nên loại bằng danh sách: mọi thứ KHÔNG phải
 * danh/động/tính từ mà hay gặp trong transcript TOEIC. Tên riêng loại bằng luật chữ hoa
 * ở `blank-transcript.ts`, không nằm ở đây.
 *
 * Chỉ cần từ >= 3 ký tự — từ ngắn hơn đã bị luật độ dài loại trước.
 */
export const FUNCTION_WORDS: ReadonlySet<string> = new Set([
  // Đại từ nhân xưng / tân ngữ / sở hữu / phản thân
  'you', 'she', 'him', 'his', 'her', 'hers', 'its', 'our', 'ours', 'they', 'them',
  'their', 'theirs', 'your', 'yours', 'mine', 'myself', 'yourself', 'yourselves',
  'himself', 'herself', 'itself', 'ourselves', 'themselves', 'someone', 'somebody',
  'something', 'anyone', 'anybody', 'anything', 'everyone', 'everybody', 'everything',
  'nobody', 'nothing', 'whoever', 'whatever',
  // Mạo từ / chỉ định / lượng từ
  'the', 'this', 'that', 'these', 'those', 'each', 'every', 'some', 'any', 'all',
  'both', 'either', 'neither', 'many', 'much', 'few', 'several', 'such', 'other',
  'another', 'own', 'same', 'more', 'most', 'less', 'least', 'enough', 'one', 'two',
  // Giới từ
  'for', 'with', 'from', 'into', 'onto', 'about', 'above', 'below', 'over', 'under',
  'after', 'before', 'during', 'since', 'until', 'till', 'between', 'among', 'through',
  'throughout', 'across', 'along', 'around', 'behind', 'beside', 'besides', 'beyond',
  'near', 'off', 'upon', 'within', 'without', 'toward', 'towards', 'against', 'per',
  'via', 'out', 'inside', 'outside', 'down', 'like', 'unlike', 'despite', 'except',
  // Liên từ
  'and', 'but', 'nor', 'yet', 'because', 'although', 'though', 'while', 'whether',
  'unless', 'than', 'then', 'also', 'otherwise', 'however', 'therefore',
  // Trợ động từ / động từ khuyết thiếu / "be"
  'was', 'were', 'are', 'been', 'being', 'has', 'have', 'had', 'having', 'does',
  'did', 'doing', 'will', 'would', 'can', 'could', 'should', 'shall', 'may', 'might',
  'must', 'cannot', 'let',
  // Từ để hỏi / quan hệ
  'what', 'who', 'whom', 'whose', 'which', 'when', 'where', 'why', 'how',
  // Trạng từ chức năng / thán từ
  'not', 'very', 'too', 'just', 'only', 'even', 'still', 'already', 'really', 'quite',
  'there', 'here', 'now', 'soon', 'yes', 'yeah', 'okay', 'well', 'please', 'maybe',
  'perhaps', 'ago', 'again', 'away', 'back', 'ever', 'never', 'always', 'often',
  'sometimes', 'usually', 'almost', 'rather', 'instead', 'actually', 'sure',
  'thanks', 'thank', 'hello', 'bye', 'sorry', 'excuse',
  // Nửa trước của dạng rút gọn KHÔNG có trong danh sách trên ("don't" → "don")
  'don', 'doesn', 'didn', 'isn', 'aren', 'wasn', 'weren', 'won', 'couldn', 'shouldn',
  'wouldn', 'haven', 'hasn', 'hadn', 'mustn', 'needn',
])
