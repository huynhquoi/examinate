export class EdgeFunctionError extends Error {
  readonly code: string | null
  readonly fields: Readonly<Record<string, string>>

  constructor(message: string, body: { error?: unknown; fields?: unknown } = {}) {
    super(message)
    this.code = typeof body.error === 'string' ? body.error : null
    this.fields = body.fields && typeof body.fields === 'object' ? (body.fields as Record<string, string>) : {}
  }
}

export async function unwrapFunctionResponse<T>(
  promise: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T> {
  const { data, error } = await promise
  if (error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null)
      if (body?.message) throw new EdgeFunctionError(String(body.message), body)
      // The import save action returns { ok: false, issues } with a 400 and no message.
      if (Array.isArray(body?.issues) && body.issues.length > 0) {
        throw new EdgeFunctionError(String(body.issues[0]))
      }
    }
    throw new EdgeFunctionError(error instanceof Error ? error.message : String(error))
  }
  return data as T
}
