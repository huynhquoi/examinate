import {
  addShape, canRedo, canUndo, clearAll, emptyHistory, redo, removeShapes, replaceShape, undo,
} from '../src/features/annotate/annotation-history.ts'
import {
  arrowHead, distToSegment, hitShape, normRect, shapeBounds, textBounds, toContentPoint, topShapeAt,
} from '../src/features/annotate/annotation-geometry.ts'
import { widthFor, type Shape } from '../src/features/annotate/annotation-types.ts'
import { hasStoredSupabaseSession } from '../src/features/annotate/teacher-session-hint.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const pen = (id: string, pts: Array<[number, number]>): Shape => ({
  id, kind: 'pen', color: '#f00', size: 4, points: pts.map(([x, y]) => ({ x, y, p: 0.5 })),
})
const rect: Shape = { id: 'r', kind: 'rect', color: '#f00', size: 4, x: 10, y: 10, w: 100, h: 50 }
const arrow: Shape = { id: 'a', kind: 'arrow', color: '#f00', size: 4, x1: 0, y1: 0, x2: 100, y2: 100 }
const text: Shape = { id: 't', kind: 'text', color: '#f00', size: 20, x: 200, y: 200, text: 'hello' }

console.log('══ history ══')
{
  let s = emptyHistory
  want(!canUndo(s) && !canRedo(s), 'rỗng: không undo/redo được')
  s = addShape(s, rect)
  s = addShape(s, arrow)
  want(s.present.length === 2, 'thêm 2 hình')
  s = undo(s)
  want(s.present.length === 1 && canRedo(s), 'undo bỏ hình cuối, redo được')
  s = redo(s)
  want(s.present.length === 2 && !canRedo(s), 'redo trả lại hình')
  s = undo(s)
  s = addShape(s, text)
  want(!canRedo(s), 'thêm hình mới xoá nhánh redo')
  s = removeShapes(s, new Set(['r']))
  want(s.present.length === 1 && s.present[0].id === 't', 'xoá theo id')
  want(undo(s).present.some((x) => x.id === 'r'), 'undo hoàn tác lần xoá')
  want(removeShapes(s, new Set(['zzz'])) === s, 'xoá id không có: không tạo bước undo')
  const edited = replaceShape(s, { ...text, text: 'bye' } as Shape)
  want(edited.present[0].kind === 'text' && edited.present[0].text === 'bye', 'sửa chữ thay đúng hình')
  const cleared = clearAll(edited)
  want(cleared.present.length === 0 && undo(cleared).present.length === 1, 'Xoá hết hoàn tác được')
  want(clearAll(emptyHistory) === emptyHistory, 'Xoá hết trên bảng trống: không tạo bước')
  let many = emptyHistory
  for (let i = 0; i < 150; i++) many = addShape(many, pen(`p${i}`, [[i, i]]))
  want(many.past.length === 100, 'trần undo 100 bước', String(many.past.length))
}

console.log('══ hit-test ══')
{
  want(distToSegment(5, 5, { x: 0, y: 0 }, { x: 10, y: 0 }) === 5, 'điểm → đoạn: chân vuông góc')
  want(distToSegment(-3, 4, { x: 0, y: 0 }, { x: 10, y: 0 }) === 5, 'điểm → đoạn: kẹp ở đầu mút')
  want(distToSegment(3, 4, { x: 0, y: 0 }, { x: 0, y: 0 }) === 5, 'đoạn suy biến thành điểm')
  const stroke = pen('s', [[0, 0], [100, 0]])
  want(hitShape(stroke, 50, 6, 6), 'nét bút: chạm trong dung sai + nửa bề rộng')
  want(!hitShape(stroke, 50, 20, 6), 'nét bút: xa thì trượt')
  want(hitShape(pen('d', [[5, 5]]), 6, 5, 4), 'nét một điểm vẫn xoá được')
  want(hitShape(rect, 50, 30, 0) && !hitShape(rect, 300, 30, 4), 'hình chữ nhật: theo khung')
  want(hitShape(arrow, 50, 52, 4) && !hitShape(arrow, 90, 10, 4), 'mũi tên: theo đoạn, không theo khung')
  want(hitShape(text, 210, 210, 0) && !hitShape(text, 400, 210, 2), 'chữ: theo khung')
  want(topShapeAt([rect, pen('top', [[50, 30], [60, 30]])], 55, 30, 4)?.id === 'top', 'chồng nhau: lấy hình trên cùng')
  want(topShapeAt([rect], 500, 500, 4) === null, 'không trúng hình nào → null')
}

console.log('══ toạ độ + khung ══')
{
  const p = toContentPoint(150, 340, { left: 100, top: 300 })
  want(p.x === 50 && p.y === 40, 'toạ độ nội dung = client − gốc vùng', JSON.stringify(p))
  const q = toContentPoint(150, 340, { left: 100, top: -200 })
  want(q.y === 540, 'cuộn trang: gốc âm vẫn cho toạ độ nội dung ổn định', String(q.y))
  const n = normRect(50, 80, 10, 20)
  want(n.x === 10 && n.y === 20 && n.w === 40 && n.h === 60, 'normRect chuẩn hoá khi kéo ngược')
  const b = shapeBounds(pen('b', [[5, 9], [20, 3], [11, 30]]))
  want(b.x === 5 && b.y === 3 && b.w === 15 && b.h === 27, 'khung của nét bút')
  want(textBounds({ x: 0, y: 0, text: '', size: 10 }).w > 0, 'khung chữ rỗng vẫn có bề rộng')
  const [a1, a2] = arrowHead(0, 0, 100, 0, 4)
  want(a1.x < 100 && a2.x < 100 && a1.y * a2.y < 0, 'đầu mũi tên đối xứng hai bên thân')
  want(widthFor('pen', 0) < widthFor('pen', 2) && widthFor('highlighter', 0) > widthFor('pen', 2), 'bề rộng theo cỡ')
  want(widthFor('pen', 9) === widthFor('pen', 2), 'cỡ ngoài khoảng bị kẹp')
}

console.log('══ gợi ý phiên GV ══')
{
  const store = (keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null })
  want(hasStoredSupabaseSession(store(['sb-127-auth-token'])), 'có khoá sb-*-auth-token')
  want(hasStoredSupabaseSession(store(['x', 'sb-abcdef-auth-token'])), 'khoá nằm giữa nhiều khoá')
  want(!hasStoredSupabaseSession(store(['examinate:practice-identity', 'examinate:theme'])), 'chỉ có token học viên → không')
  want(!hasStoredSupabaseSession(store([])), 'kho trống → không')
}

process.exit(h.summary('logic chú thích (history, hit-test, toạ độ) đúng'))
