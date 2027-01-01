import { formatVnd, parseVnd } from '../src/features/teacher/tuition/format-vnd.ts'
import { monthLabel, monthsRange } from '../src/features/teacher/tuition/tuition-months.ts'
import { tuitionStatus } from '../src/features/teacher/tuition/tuition-status.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

console.log('══ định dạng và đọc số tiền ══')
want(formatVnd(1500000) === '1.500.000 đ' && formatVnd(0) === '0 đ' && formatVnd(-200000) === '-200.000 đ', 'hiện dấu chấm hàng nghìn')
want(['1500000', '1.500.000', '1 500 000', ' 1500000 '].every((t) => parseVnd(t) === 1500000), 'nhận chữ số, dấu chấm, khoảng trắng')
want(parseVnd('0') === 0 && parseVnd('1000000000') === 1e9 && parseVnd('1000000001') === null, 'từ 0 đến 1 tỷ')
want(['', '-5', '1.5', '1,5', '1500000.5', '1e6', 'abc', '100k', '1.50.000', '1500 đ'].every((t) => parseVnd(t) === null), 'từ chối số âm, số lẻ, chữ, nhóm sai')

console.log('\n══ trạng thái ══')
const label = (due: number | null, net: number, outstanding = 0, overpaid = 0) => tuitionStatus({ due, net, outstanding, overpaid }).label
want(label(null, 0) === 'Chưa đặt' && label(null, 100, 0, 100) === 'Chưa đặt', 'chưa có mức → Chưa đặt')
want(label(0, 0) === 'Miễn phí' && label(0, 50, 0, 50) === 'Đóng thừa', 'mức 0 đ → Miễn phí, đã đóng thì là Đóng thừa')
want(label(100, 0, 100) === 'Chưa đóng' && label(100, 40, 60) === 'Còn nợ', 'chưa đóng và còn nợ')
want(label(100, 100) === 'Đã đủ' && label(100, 120, 0, 20) === 'Đóng thừa', 'đã đủ và đóng thừa')

console.log('\n══ 12 tháng gần nhất ══')
want(monthsRange('2027-01-15').from === '2026-02-01' && monthsRange('2026-12-31').from === '2026-01-01' && monthsRange('2027-11-30').from === '2026-12-01', 'lùi đúng 11 tháng, qua năm cũng đúng')
want(monthLabel('2027-01') === '01/2027', 'nhãn tháng')

process.exit(h.summary('tuition-format đúng — đọc, hiện số tiền và nhãn trạng thái'))
