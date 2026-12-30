import {
  inPlayOrder,
  positionAfterEnded,
  positionAt,
  segmentStart,
  totalDuration,
  type AudioSegment,
} from '../src/features/exam/audio/listening-timeline.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const mk = (part: number, orderIndex: number, durationSeconds: number): AudioSegment => ({
  groupId: `g-p${part}-${orderIndex}`,
  part,
  orderIndex,
  path: `/p${part}-${orderIndex}.mp3`,
  durationSeconds,
})

const PARTS = [mk(1, 0, 100), mk(2, 0, 200), mk(3, 0, 300), mk(4, 0, 400)]

const at = (offset: number) => positionAt(PARTS, offset)

console.log('\n══ trong từng part ══')
{
  want(at(0)?.index === 0 && at(0)?.offsetInSegment === 0, 'giây 0 → đoạn đầu, giây 0', JSON.stringify(at(0)))
  want(at(50)?.index === 0 && at(50)?.offsetInSegment === 50, 'giây 50 → đoạn 1, giây 50', JSON.stringify(at(50)))
  want(at(150)?.index === 1 && at(150)?.offsetInSegment === 50, 'giây 150 → đoạn 2, giây 50', JSON.stringify(at(150)))
  want(at(500)?.index === 2 && at(500)?.offsetInSegment === 200, 'giây 500 → đoạn 3, giây 200', JSON.stringify(at(500)))
  want(at(999)?.index === 3 && at(999)?.offsetInSegment === 399, 'giây 999 → đoạn 4, giây 399', JSON.stringify(at(999)))
}

console.log('\n══ BIÊN giữa hai đoạn — chỗ dễ lệch một giây nhất ══')
{
  want(at(99)?.index === 0 && at(99)?.offsetInSegment === 99, 'giây 99 → CUỐI đoạn 1', JSON.stringify(at(99)))
  want(at(100)?.index === 1 && at(100)?.offsetInSegment === 0, 'giây 100 → ĐẦU đoạn 2, không phải cuối đoạn 1', JSON.stringify(at(100)))
  want(at(299)?.index === 1 && at(299)?.offsetInSegment === 199, 'giây 299 → cuối đoạn 2', JSON.stringify(at(299)))
  want(at(300)?.index === 2 && at(300)?.offsetInSegment === 0, 'giây 300 → đầu đoạn 3', JSON.stringify(at(300)))
  want(at(600)?.index === 3 && at(600)?.offsetInSegment === 0, 'giây 600 → đầu đoạn 4', JSON.stringify(at(600)))
}

console.log('\n══ hết audio ══')
{
  want(at(1000) === null, 'giây 1000 = đúng tổng độ dài → null (hết audio)', JSON.stringify(at(1000)))
  want(at(1500) === null, 'vượt tổng độ dài → null')
  want(at(999) !== null, 'ĐỐI CHỨNG: giây 999 vẫn còn audio để phát')
}

console.log('\n══ đầu vào bất thường ══')
{
  want(at(-50)?.index === 0 && at(-50)?.offsetInSegment === 0, 'offset âm → kẹp về đầu', JSON.stringify(at(-50)))
  want(at(50.7)?.offsetInSegment === 50, 'offset thập phân → làm tròn xuống', JSON.stringify(at(50.7)))
  want(positionAt([], 0) === null, 'không có đoạn nào → null (đề Reading-only)')
}

console.log('\n══ totalDuration ══')
{
  want(totalDuration(PARTS) === 1000, 'tổng = 1000', String(totalDuration(PARTS)))
  want(totalDuration([]) === 0, 'mảng rỗng → 0')
}

console.log('\n══ inPlayOrder: (part, order_index) ══')
{
  const shuffled = [mk(3, 0, 300), mk(1, 0, 100), mk(4, 0, 400), mk(2, 0, 200)]
  const ordered = inPlayOrder(shuffled)
  want(
    ordered.map((p) => p.part).join(',') === '1,2,3,4',
    'sắp lại đúng thứ tự part',
    ordered.map((p) => p.part).join(','),
  )
  want(shuffled[0].part === 3, 'KHÔNG mutate mảng đầu vào', String(shuffled[0].part))
  want(positionAt(ordered, 150)?.index === 1, 'ĐỐI CHỨNG: sắp rồi thì offset ra đúng đoạn')
}
{
  const p2 = [mk(2, 3, 10), mk(2, 1, 10), mk(2, 0, 10), mk(2, 2, 10)]
  const ordered = inPlayOrder(p2)
  want(
    ordered.map((s) => s.orderIndex).join(',') === '0,1,2,3',
    'CÙNG part thì sắp theo order_index',
    ordered.map((s) => s.orderIndex).join(','),
  )
  want(positionAt(ordered, 25)?.index === 2, 'offset rơi đúng đoạn thứ ba')
}

console.log('\n══ segmentStart + positionAfterEnded: hết đoạn thì KHÔNG phát lại đoạn vừa xong ══')
{
  const at = (p: ReturnType<typeof positionAt>) => (p ? `${p.index}@${p.offsetInSegment}` : 'null')
  const starts = PARTS.map((_, i) => segmentStart(PARTS, i)).join(',')
  want(starts === '0,100,300,600', 'mốc đầu từng đoạn', starts)
  want(at(positionAt(PARTS, 99)) === '0@99', 'ĐỐI CHỨNG: đồng hồ 99s vẫn nằm trong đoạn đầu')
  const early = at(positionAfterEnded(PARTS, 0, 99))
  want(early === '1@0', 'file hết sớm hơn độ dài đã làm tròn → sang đầu đoạn kế', early)
  const ahead = at(positionAfterEnded(PARTS, 0, 105))
  want(ahead === '1@5', 'đồng hồ đã sang đoạn kế → giữ đúng vị trí', ahead)
  const last = at(positionAfterEnded(PARTS, 3, 999))
  want(last === 'null', 'hết đoạn cuối → hết bài nghe', last)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('listening-timeline đúng'))
