// Google refuses to sign in inside embedded browsers (disallowed_useragent).
export function isInAppBrowser(userAgent: string): boolean {
  return /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|\bLine\//i.test(userAgent)
}
