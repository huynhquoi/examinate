import { isInAppBrowser } from '../src/features/auth/in-app-browser.ts'
import { ACCOUNT_NOT_PROVISIONED, parseOAuthError } from '../src/features/auth/oauth-return.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

console.log('══ lỗi Google trả về trên URL ══')
const refused = 'error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed'
want(parseOAuthError(`?${refused}`, '') === ACCOUNT_NOT_PROVISIONED, 'email lạ, lỗi ở query')
want(parseOAuthError('', `#${refused}`) === ACCOUNT_NOT_PROVISIONED, 'email lạ, lỗi ở hash')
const cancelled = parseOAuthError('?error=access_denied', '')
want(cancelled !== null && cancelled !== ACCOUNT_NOT_PROVISIONED, 'bấm Huỷ ở Google → thông báo chung')
want(parseOAuthError('', '') === null, 'URL thường → không có lỗi')
want(parseOAuthError('?q=error', '#access_token=abc') === null, 'đăng nhập thành công → không có lỗi')

console.log('══ trình duyệt nhúng ══')
const CHROME = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36'
want(isInAppBrowser(`${CHROME} Zalo android/24060168`), 'Zalo')
want(isInAppBrowser(`${CHROME} [FB_IAB/FB4A;FBAV/468.0;]`), 'Facebook / Messenger Android')
want(isInAppBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 [FBAN/MessengerForiOS;FBAV/460]'), 'Messenger iOS')
want(!isInAppBrowser(CHROME), 'Chrome Android → không')
want(!isInAppBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605 Version/17.5 Mobile/15E148 Safari/604.1'), 'Safari iOS → không')
want(!isInAppBrowser('Mozilla/5.0 (X11; CrOS) Chrome/126.0 Safari/537.36 Online/1.0'), 'chuỗi "Online/" không bị nhận nhầm là Line')

want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('hàm phụ đăng nhập đúng'))
