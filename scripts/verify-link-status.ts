/**
 * Test `exam-link-status.ts` — logic thuần, chạy offline, không cần DB.
 *
 * Hai thứ file này bảo vệ:
 *
 *   1. THỨ TỰ ƯU TIÊN của `linkState`. Link vừa chặn vừa hết hạn phải hiện "Đã chặn":
 *      đó là việc GV đã LÀM. Nói "hết hạn" làm GV tưởng chỉ cần gia hạn là xong.
 *
 *   2. `suggestMaxUses` KHỚP ĐÚNG luật khớp lớp của RPC. Ở DB, `s.class_label =
 *      link.class_label` không bao giờ đúng với NULL, nên em chưa gán lớp KHÔNG vào
 *      được link gán lớp. Cap đếm em đó vào là hứa một con số mà DB không cho.
 *
 * Chạy: npm run verify:link-status
 */
import {
  canReopen,
  classLabels,
  isUsable,
  linkState,
  LINK_STATE_LABEL,
  MAX_USES_CEILING,
  suggestMaxUses,
  type LinkRow,
} from '../src/features/teacher/exam-link-status.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

const NOW = Date.parse('2026-08-05T12:00:00Z')
const inHours = (n: number) => new Date(NOW + n * 3600_000).toISOString()

const link = (over: Partial<LinkRow> = {}): LinkRow => ({
  id: 'l1',
  slug: 's1',
  label: null,
  class_label: null,
  expires_at: inHours(1),
  max_uses: 30,
  uses: 0,
  revoked_at: null,
  created_at: inHours(-1),
  ...over,
})

console.log('\n══ linkState ══')
check(linkState(link(), NOW) === 'usable', 'link mới, còn hạn, chưa đầy → usable')
check(linkState(link({ revoked_at: inHours(-0.5) }), NOW) === 'revoked', 'đã chặn → revoked')
check(linkState(link({ expires_at: inHours(-1) }), NOW) === 'expired', 'quá hạn → expired')
check(linkState(link({ uses: 30, max_uses: 30 }), NOW) === 'full', 'uses = max_uses → full')
check(linkState(link({ uses: 29, max_uses: 30 }), NOW) === 'usable', 'còn 1 lượt → vẫn usable')

console.log('\n══ thứ tự ưu tiên ══')
check(
  linkState(link({ revoked_at: inHours(-1), expires_at: inHours(-2) }), NOW) === 'revoked',
  'chặn + hết hạn → "Đã chặn" (việc GV đã LÀM, không phải chuyện thời gian)',
)
check(
  linkState(link({ revoked_at: inHours(-1), uses: 30, max_uses: 30 }), NOW) === 'revoked',
  'chặn + hết lượt → "Đã chặn"',
)
check(
  linkState(link({ expires_at: inHours(-1), uses: 30, max_uses: 30 }), NOW) === 'expired',
  'hết hạn + hết lượt → "hết hạn" (gia hạn một mình không cứu được, nhưng nói đúng thứ chặn trước)',
)

console.log('\n══ biên thời gian ══')
check(
  linkState(link({ expires_at: new Date(NOW).toISOString() }), NOW) === 'expired',
  'hạn ĐÚNG BẰNG now → expired (khớp `now() >= expires_at` ở RPC)',
)
check(
  linkState(link({ expires_at: new Date(NOW + 1000).toISOString() }), NOW) === 'usable',
  'ĐỐI CHỨNG: hạn sau now 1 giây → vẫn usable',
)

console.log('\n══ isUsable ══')
check(isUsable(link(), NOW), 'link sống → copy được')
check(!isUsable(link({ revoked_at: inHours(-1) }), NOW), 'link đã chặn → không còn là link sống')

console.log('\n══ canReopen — nút "Mở lại" chỉ hứa thứ nó làm được ══')
check(canReopen(link({ revoked_at: inHours(-1) })), 'link bị chặn, còn lượt → mở lại được')
check(canReopen(link({ expires_at: inHours(-1) })), 'link hết hạn, còn lượt → mở lại được')
check(
  !canReopen(link({ uses: 30, max_uses: 30, revoked_at: inHours(-1) })),
  'HẾT LƯỢT → KHÔNG mở lại được, dù đang bị chặn (gia hạn không thêm lượt nào)',
)
check(
  canReopen(link({ uses: 29, max_uses: 30, expires_at: inHours(-1) })),
  'ĐỐI CHỨNG: còn đúng 1 lượt → vẫn mở lại được',
)

console.log('\n══ nhãn trạng thái ══')
// "Rút" nghe như một chiều; từ khi có `useReopenLink` thì nó đảo được, và nhãn phải nói
// đúng điều đó — bằng không GV không bao giờ thử bấm mở lại.
check(LINK_STATE_LABEL.revoked === 'Đã chặn', 'revoked → "Đã chặn", KHÔNG phải "Đã rút"', LINK_STATE_LABEL.revoked)
check(LINK_STATE_LABEL.usable === 'Dùng được', 'usable → "Dùng được"')

console.log('\n══ suggestMaxUses ══')
const roster = [
  { class_label: 'A1' },
  { class_label: 'A1' },
  { class_label: 'B2' },
  { class_label: null },
]
check(suggestMaxUses(roster, null) === 4, 'link cả lớp → đếm hết roster', String(suggestMaxUses(roster, null)))
check(suggestMaxUses(roster, 'A1') === 2, 'link lớp A1 → đúng 2 em', String(suggestMaxUses(roster, 'A1')))
check(suggestMaxUses(roster, 'B2') === 1, 'link lớp B2 → đúng 1 em', String(suggestMaxUses(roster, 'B2')))
check(
  suggestMaxUses(roster, 'A1') !== 3,
  'em CHƯA GÁN LỚP không được đếm vào link gán lớp (khớp luật NULL của RPC)',
)
check(suggestMaxUses([], null) === 1, 'roster rỗng → 1, không phải 0 (CHECK ở DB đòi ≥ 1)')
check(
  suggestMaxUses(roster, 'khong-co-lop-nay') === 1,
  'lớp không tồn tại → 1, không phải 0',
)
check(
  suggestMaxUses(Array.from({ length: 500 }, () => ({ class_label: null })), null) ===
    MAX_USES_CEILING,
  'roster 500 em → kẹp về trần 200 (CHECK ở DB)',
)

console.log('\n══ classLabels ══')
check(
  JSON.stringify(classLabels(roster)) === JSON.stringify(['A1', 'B2']),
  'lọc trùng, bỏ null, sắp thứ tự',
  JSON.stringify(classLabels(roster)),
)
check(
  classLabels([{ class_label: '  ' }, { class_label: null }]).length === 0,
  'lớp toàn khoảng trắng không thành một mục để chọn',
)

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('exam-link-status đúng'))
