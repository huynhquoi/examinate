/**
 * Test `audio-part-map.ts` — suy ra "đang ở file nào, giây nào" từ một con số.
 *
 * Vì sao đáng test kỹ: sai ở đây nghĩa là học sinh reload giữa bài rồi resume vào
 * SAI FILE — nghe lại một part đã qua, hoặc nhảy mất cả một part. Không có lỗi nào
 * hiện ra; băng vẫn chạy, chỉ là chạy sai chỗ.
 *
 * Chạy: npm run verify:audio-part-map
 */
import {
  inPlayOrder,
  positionAt,
  totalDuration,
  type AudioPart,
} from '../src/features/exam/audio/audio-part-map.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const mk = (part: number, durationSeconds: number): AudioPart => ({
  part,
  path: `/p${part}.mp3`,
  durationSeconds,
})

/** Bốn part với độ dài KHÁC NHAU — độ dài bằng nhau sẽ che lỗi cộng dồn. */
const PARTS = [mk(1, 100), mk(2, 200), mk(3, 300), mk(4, 400)] // tổng 1000

const at = (offset: number) => positionAt(PARTS, offset)

console.log('\n══ trong từng part ══')
{
  want(at(0)?.index === 0 && at(0)?.offsetInPart === 0, 'giây 0 → part đầu, giây 0', JSON.stringify(at(0)))
  want(at(50)?.index === 0 && at(50)?.offsetInPart === 50, 'giây 50 → part 1, giây 50', JSON.stringify(at(50)))
  want(at(150)?.index === 1 && at(150)?.offsetInPart === 50, 'giây 150 → part 2, giây 50', JSON.stringify(at(150)))
  want(at(500)?.index === 2 && at(500)?.offsetInPart === 200, 'giây 500 → part 3, giây 200', JSON.stringify(at(500)))
  want(at(999)?.index === 3 && at(999)?.offsetInPart === 399, 'giây 999 → part 4, giây 399', JSON.stringify(at(999)))
}

console.log('\n══ BIÊN giữa hai part — chỗ dễ lệch một giây nhất ══')
{
  // Giây 99 vẫn trong part 1 (part 1 dài 100: giây 0..99).
  want(at(99)?.index === 0 && at(99)?.offsetInPart === 99, 'giây 99 → CUỐI part 1', JSON.stringify(at(99)))
  // Giây 100 = đã hết part 1 → đầu part 2. Dùng `<=` trong vòng lặp là kẹt ở đây.
  want(at(100)?.index === 1 && at(100)?.offsetInPart === 0, 'giây 100 → ĐẦU part 2, không phải cuối part 1', JSON.stringify(at(100)))
  want(at(299)?.index === 1 && at(299)?.offsetInPart === 199, 'giây 299 → cuối part 2', JSON.stringify(at(299)))
  want(at(300)?.index === 2 && at(300)?.offsetInPart === 0, 'giây 300 → đầu part 3', JSON.stringify(at(300)))
  want(at(600)?.index === 3 && at(600)?.offsetInPart === 0, 'giây 600 → đầu part 4', JSON.stringify(at(600)))
}

console.log('\n══ hết audio ══')
{
  want(at(1000) === null, 'giây 1000 = đúng tổng độ dài → null (hết audio)', JSON.stringify(at(1000)))
  want(at(1500) === null, 'vượt tổng độ dài → null')
  // Trả null thay vì kẹp về cuối part 4: "hết audio" khác "đang ở cuối part 4",
  // gộp lại thì màn hình phát lặp mấy giây cuối mãi.
  want(at(999) !== null, 'ĐỐI CHỨNG: giây 999 vẫn còn audio để phát')
}

console.log('\n══ đầu vào bất thường ══')
{
  want(at(-50)?.index === 0 && at(-50)?.offsetInPart === 0, 'offset âm → kẹp về đầu', JSON.stringify(at(-50)))
  want(at(50.7)?.offsetInPart === 50, 'offset thập phân → làm tròn xuống', JSON.stringify(at(50.7)))
  want(positionAt([], 0) === null, 'không có part nào → null (đề Reading-only)')
}

console.log('\n══ totalDuration ══')
{
  want(totalDuration(PARTS) === 1000, 'tổng = 1000', String(totalDuration(PARTS)))
  want(totalDuration([]) === 0, 'mảng rỗng → 0')
}

console.log('\n══ inPlayOrder ══')
{
  // Server đã order, nhưng thứ tự phát sai = nghe Part 3 trước Part 1.
  const shuffled = [mk(3, 300), mk(1, 100), mk(4, 400), mk(2, 200)]
  const ordered = inPlayOrder(shuffled)
  want(
    ordered.map((p) => p.part).join(',') === '1,2,3,4',
    'sắp lại đúng thứ tự part',
    ordered.map((p) => p.part).join(','),
  )
  // Không được sửa mảng gốc — caller có thể còn dùng nó.
  want(shuffled[0].part === 3, 'KHÔNG mutate mảng đầu vào', String(shuffled[0].part))
  // ĐỐI CHỨNG: sau khi sắp, positionAt tính đúng theo thứ tự phát.
  want(positionAt(ordered, 150)?.index === 1, 'ĐỐI CHỨNG: sắp rồi thì offset ra đúng part')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('audio-part-map đúng'))
