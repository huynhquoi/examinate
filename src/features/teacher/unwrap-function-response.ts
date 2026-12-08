export class EdgeFunctionError extends Error {}

export async function unwrapFunctionResponse<T>(
  promise: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T> {
  const { data, error } = await promise
  if (error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null)
      if (body?.message) throw new EdgeFunctionError(String(body.message))
      // The import save action returns { ok: false, issues } with a 400 and no message.
      if (Array.isArray(body?.issues) && body.issues.length > 0) {
        throw new EdgeFunctionError(String(body.issues[0]))
      }
    }
    throw new EdgeFunctionError(error instanceof Error ? error.message : String(error))
  }
  return data as T
}
