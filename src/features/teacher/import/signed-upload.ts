export type SignedUpload = { name: string; path: string; url: string; contentType: string }

export async function putSignedUpload(up: SignedUpload, file: File): Promise<void> {
  let res: Response
  try {
    // The URL is signed for the server's Content-Type; file.type can differ (e.g. .m4a) and would get a 403.
    res = await fetch(up.url, { method: 'PUT', body: file, headers: { 'Content-Type': up.contentType } })
  } catch {
    throw new Error('không kết nối được tới kho media (mất mạng hoặc bị chặn CORS)')
  }
  if (!res.ok) {
    const code = /<Code>([^<]+)<\/Code>/.exec(await res.text().catch(() => ''))?.[1]
    throw new Error(`HTTP ${res.status}${code ? ` ${code}` : ''}`)
  }
}
