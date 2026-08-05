/**
 * Bóc lỗi của Edge Function thành một Error đọc được.
 *
 * `supabase.functions.invoke` trả `FunctionsHttpError` với `error.message` chỉ nói
 * "non-2xx status code" — thông điệp THẬT nằm trong body của response, giữ ở
 * `error.context`. Không bóc thì mọi lỗi server đều hiện ra một câu vô nghĩa như nhau,
 * và GV không biết mình sai gì.
 */
export class EdgeFunctionError extends Error {
  /**
   * Trường `error` trong body — mã lỗi máy đọc được (`edit_published`, `forbidden`…).
   *
   * `message` là câu chữ cho người và có thể đổi bất cứ lúc nào; rẽ nhánh UI theo nó là
   * mở đường cho một lần sửa chính tả làm hỏng logic. Caller nào cần phân biệt loại lỗi
   * thì đọc `code`.
   */
  code?: string
}

export async function unwrapFunctionResponse<T>(
  promise: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T> {
  const { data, error } = await promise
  if (error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null)
      if (body?.message) {
        const err = new EdgeFunctionError(String(body.message))
        if (typeof body.error === 'string') err.code = body.error
        throw err
      }
      // `save` trả `{ ok:false, issues:[...] }` kèm 400 — không có `message`.
      if (Array.isArray(body?.issues) && body.issues.length > 0) {
        throw new EdgeFunctionError(String(body.issues[0]))
      }
    }
    throw new EdgeFunctionError(error instanceof Error ? error.message : String(error))
  }
  return data as T
}
