/// <reference types="vite/client" />
import { EXAMS_SCHEMA } from '../src/features/teacher/exams/exams-schema.ts'
import {
  chooseFilter,
  PEOPLE_SCHEMA,
  upgradePeopleLink,
  type PeopleFilter,
  type PeopleFilters,
} from '../src/features/teacher/people/people-schema.ts'
import { nextSort, patchTableParams, readTableParams, type TableSchema } from '../src/features/teacher/table/table-params.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want
want(harnessCountsFailures(), 'harness đếm được FAIL')

const SCHEMA: TableSchema<'role' | 'class'> = {
  filters: { role: (v) => ['teacher', 'student'].includes(v), class: (v) => /^c\d$/.test(v) },
  sorts: ['name', '-name', 'created', '-created'],
  defaultSort: 'name',
}
const read = (search: string) => readTableParams(new URLSearchParams(search), SCHEMA)
const patch = (search: string, change: Parameters<typeof patchTableParams<'role' | 'class'>>[1]) =>
  patchTableParams(new URLSearchParams(search), change, SCHEMA).toString()

console.log('\n══ 1. đọc URL ══')
const EMPTY = JSON.stringify({ q: '', page: 1, sort: 'name', filters: { role: null, class: null } })
want(JSON.stringify(read('')) === EMPTY, 'URL trống → mặc định')
want(JSON.stringify(read('role=hacker&class=zz&sort=drop&page=-3')) === EMPTY, 'giá trị lạ → mặc định')
for (const page of ['0', '01', '1.5', '1e3', 'abc', '99999999', ' 2']) {
  want(read(`page=${encodeURIComponent(page)}`).page === 1, `page="${page}" → 1`)
}
const full = read('q=%20lan%20&role=student&class=c1&sort=-created&page=3')
want(full.q === 'lan' && full.page === 3 && full.sort === '-created', 'đọc đúng tìm, trang, sắp xếp')
want(full.filters.role === 'student' && full.filters.class === 'c1', 'đọc đúng bộ lọc')
want(read(`q=${'a'.repeat(500)}`).q.length === 100, 'ô tìm quá dài bị cắt')
want(read('page=999999').page === 999999 && read('page=1000000').page === 1, 'số trang tối đa 6 chữ số')
want(read('q=%20%20').q === '', 'ô tìm chỉ có khoảng trắng → rỗng')
want(read('role=teacher&role=student').filters.role === 'teacher', 'tham số lặp: lấy giá trị đầu')
want(read('role=Teacher&class=c10').filters.role === null && read('class=c10').filters.class === null, 'bộ lọc phân biệt hoa thường, class c10 bị loại')
want(read('role=').filters.role === null, 'bộ lọc rỗng → null')
want(read('sort=-created').sort === '-created', 'sắp xếp giảm dần được nhận')

console.log('\n══ 2. ghi URL ══')
want(patch('role=student&page=4', { filters: { role: 'teacher' } }) === 'role=teacher', 'đổi bộ lọc → về trang 1')
want(patch('q=a&page=4', { q: 'b' }) === 'q=b', 'đổi ô tìm → về trang 1')
want(patch('page=4', { sort: '-name' }) === 'sort=-name', 'đổi sắp xếp → về trang 1')
want(patch('sort=-name', { sort: 'name' }) === '', 'sắp xếp mặc định không ghi lên URL')
want(patch('q=a&role=student', { page: 2 }) === 'q=a&role=student&page=2', 'đổi trang giữ bộ lọc')
want(patch('page=2', { page: 1 }) === '', 'trang 1 không ghi lên URL')
want(patch('role=student', { filters: { role: null } }) === '', 'bỏ lọc xoá tham số')
want(patch('q=a', { q: '   ' }) === '', 'ô tìm toàn khoảng trắng xoá tham số')
want(patch('', { q: '  lan  ' }) === 'q=lan', 'ô tìm được cắt khoảng trắng khi ghi')
want(patch('', { q: 'a'.repeat(500) }) === `q=${'a'.repeat(100)}`, 'ô tìm quá dài bị cắt khi ghi')
const emoji = `${'a'.repeat(99)}😀b`
want(read(`q=${encodeURIComponent(emoji)}`).q === `${'a'.repeat(99)}😀`, 'cắt ô tìm không làm hỏng emoji')
want(patch('role=student&q=x', { page: 3 }) === 'role=student&q=x&page=3', 'đổi trang không đụng ô tìm và bộ lọc')
want(patch('page=3', { page: 0 }) === '', 'trang 0 không ghi lên URL')
want(patch('role=student', { filters: { role: '' } }) === '', 'bộ lọc rỗng xoá tham số')
want(patch('role=student', { q: 'x' }) === 'role=student&q=x', 'không gửi bộ lọc thì giữ nguyên bộ lọc')
want(patch('tab=x&role=student', { filters: { role: 'teacher' } }) === 'tab=x&role=teacher', 'giữ tham số không thuộc bảng')
const source = new URLSearchParams('page=4')
patchTableParams(source, { q: 'a' }, SCHEMA)
want(source.toString() === 'page=4', 'không sửa URLSearchParams đầu vào')

console.log('\n══ 3. bấm tiêu đề cột ══')
want(nextSort('created', 'name') === 'name', 'cột khác → tăng dần')
want(nextSort('name', 'name') === '-name', 'bấm lại → giảm dần')
want(nextSort('-name', 'name') === 'name', 'bấm lần ba → tăng dần')

console.log('\n══ 4. bộ lọc tag của trang Đề thi ══')
const tagIds = Array.from({ length: 25 }, () => crypto.randomUUID()).join(',')
const readTag = (value: string) => readTableParams(new URLSearchParams({ tag: value }), EXAMS_SCHEMA).filters.tag
want(readTag(tagIds) === tagIds, '25 tag cùng lúc vẫn đọc được')
for (const bad of ['x', `${tagIds},`, `${tagIds},x`]) want(readTag(bad) === null, `tag sai dạng → bỏ qua (${bad.slice(-6)})`)

console.log('\n5. Trang Người dùng: trạng thái lọc được, link cũ vẫn mở đúng chỗ')
const people = (query: string) => readTableParams(new URLSearchParams(query), PEOPLE_SCHEMA).filters
want(people('role=teacher&status=disabled').role === 'teacher', 'role=teacher được nhận')
want(people('role=teacher&status=disabled').status === 'disabled', 'status=disabled được nhận')
want(people('status=la').status === null, 'status lạ bị bỏ qua')
want(people('role=orphan').role === null, 'role=orphan không còn là vai trò')
want(people('class=none').class === 'none', 'class=none được nhận')
want(people('class=abc').class === null, 'class không phải mã lớp bị bỏ qua')

const upgrade = (query: string) => upgradePeopleLink(new URLSearchParams(query))?.toString() ?? null
want(upgrade('role=no-account&q=an&page=3') === 'q=an&status=no-account', 'role=no-account cũ → status, giữ ô tìm, về trang 1')
want(upgrade('role=orphan&class=none') === 'status=orphan', 'role=orphan cũ → status, bỏ lọc lớp')
want(upgrade('role=student') === null, 'role=student giữ nguyên')
want(upgrade('class=none') === null, 'class=none giữ nguyên')

const NO_FILTER = { role: null, status: null, class: null }
const choose = (from: Partial<PeopleFilters>, name: PeopleFilter, value: string | null) =>
  JSON.stringify(chooseFilter({ ...NO_FILTER, ...from }, name, value))
const only = (filters: Partial<PeopleFilters>) => JSON.stringify({ ...NO_FILTER, ...filters })
want(choose({ role: 'student', class: 'none' }, 'status', 'orphan') === only({ status: 'orphan' }), 'chọn Thiếu hồ sơ bỏ vai trò và lớp')
want(choose({ class: 'none' }, 'role', 'teacher') === only({ role: 'teacher' }), 'chọn Giáo viên bỏ lọc lớp')
want(choose({ role: 'admin' }, 'class', 'none') === only({ class: 'none' }), 'chọn lớp bỏ vai trò không có lớp')
want(choose({ status: 'orphan' }, 'role', 'student') === only({ role: 'student' }), 'chọn vai trò bỏ Thiếu hồ sơ')
want(choose({ role: 'student' }, 'status', 'disabled') === only({ role: 'student', status: 'disabled' }), 'vai trò và trạng thái dùng chung được')

process.exit(h.summary('trạng thái bảng trên URL đúng'))
