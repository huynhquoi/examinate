/**
 * Ép MỌI Edge Function chạy CÙNG vùng với database prod (Sydney, `ap-southeast-2`).
 *
 * VÌ SAO: mặc định Supabase chạy function ở vùng GẦN NGƯỜI GỌI — từ Việt Nam là Seoul
 * (`ap-northeast-2`) — trong khi database nằm ở Sydney. Mỗi function hỏi DB nhiều lượt
 * NỐI TIẾP (vd `dictation-start`: token → học sinh → last_seen → đề → group → ký URL = 6
 * lượt), lượt nào cũng đi Seoul ↔ Sydney ~130–150ms. Chạy ở Sydney thì chỉ chuyến
 * client → function đi xa một lần, các lượt hỏi DB còn vài ms.
 *
 * VÌ SAO QUERY PARAM, KHÔNG PHẢI option `region` của supabase-js: option đó gắn thêm header
 * `x-region`, header lạ → preflight CORS bị chặn (`_shared/http.ts` không cho phép nó).
 * `forceFunctionRegion` là cách Supabase tài liệu hoá riêng cho request CORS.
 *
 * Vùng DB của một project Supabase cố định suốt đời project, nên hằng số ở đây. Local
 * stack bỏ qua param này (function không đọc nó).
 */
export const EDGE_FUNCTION_REGION = 'ap-southeast-2'

/**
 * Gắn `forceFunctionRegion` vào tên function (có thể đã kèm `?action=...`).
 * Dùng được cho cả `fetch(`${FUNCTIONS_BASE}/${…}`)` lẫn `supabase.functions.invoke(…)`.
 */
export function withFunctionRegion(nameWithQuery: string): string {
  const sep = nameWithQuery.includes('?') ? '&' : '?'
  return `${nameWithQuery}${sep}forceFunctionRegion=${EDGE_FUNCTION_REGION}`
}
