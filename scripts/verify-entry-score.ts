import { classDatesLabel } from '../src/features/teacher/classes/class-dates.ts'
import { entryScoreForm, parseEntryScore, shownTotal } from '../src/features/teacher/student-detail/entry-score.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want
const form = (total: string, listening = '', reading = '') => ({ total, listening, reading })
const ok = (...args: Parameters<typeof form>) => 'score' in parseEntryScore(form(...args))

console.log('══ điểm đầu vào ══')
want(ok('10') && ok('990') && ok('', '5', '5') && ok('', '495', '495'), 'các mép hợp lệ')
want(['7', '5', '995', '0', '-10', '12.5', 'abc', ''].every((t) => !ok(t)), 'tổng sai → từ chối')
want(!ok('300', '300') && !ok('300', '', '300'), 'chỉ một trong hai kỹ năng → từ chối')
want(!ok('', '0', '500') && !ok('', '252', '248') && !ok('', '500', '5'), 'kỹ năng ngoài 5–495 hoặc lẻ → từ chối')
want(shownTotal(form('700', '300', '200')) === '500' && shownTotal(form('700', '300')) === '700', 'đủ Nghe và Đọc thì tổng tự cộng')
want(JSON.stringify(parseEntryScore(form('700'))) === '{"score":{"total":700,"listening":null,"reading":null}}', 'chỉ có tổng → Nghe và Đọc là null')
want(JSON.stringify(parseEntryScore(form('', '300', '200'))) === '{"score":{"total":500,"listening":300,"reading":200}}', 'có Nghe và Đọc → gửi đủ ba số')

const typed = [{ listening: '300' }, { reading: '5' }, { reading: '' }, { listening: '' }].reduce((f, step) => ({ ...f, ...step }), form(''))
want('error' in parseEntryScore(typed), 'gõ rồi xoá Nghe và Đọc → không còn tổng cộng dở')
want(shownTotal(entryScoreForm({ total: 500, listening: 300, reading: 200 })) === '500' && entryScoreForm({ total: 700, listening: null, reading: null }).total === '700', 'mở form hiện đúng tổng đang lưu')

console.log('\n══ ngày lớp ══')
want(classDatesLabel('2027-01-05', '2027-03-30') === 'Từ 05/01/2027 đến 30/03/2027', 'đủ hai ngày')
want(classDatesLabel('2027-01-05', null) === 'Từ 05/01/2027' && classDatesLabel(null, '2027-03-30') === 'Đến 30/03/2027', 'chỉ một ngày')
want(classDatesLabel(null, null) === null, 'chưa đặt ngày → không hiện gì')

process.exit(h.summary('entry-score đúng — luật điểm, tổng tự cộng, nhãn ngày lớp'))
