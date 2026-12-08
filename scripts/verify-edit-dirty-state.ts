import { readFileSync } from 'node:fs'
import {
  answerChanged,
  changedQuestionIds,
  isGroupDirty,
  normalizeGroup,
  visiblePassageSlots,
  normalizeText,
} from '../src/features/teacher/edit/group-dirty-state.ts'
import type { EditableGroup, EditableQuestion } from '../src/features/teacher/edit/edit-types.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

function question(overrides: Partial<EditableQuestion> = {}): EditableQuestion {
  return {
    id: 'q-1',
    group_id: 'g-1',
    part: 5,
    question_no: 101,
    question_text: 'Đề bài',
    option_a: 'a',
    option_b: 'b',
    option_c: 'c',
    option_d: 'd',
    correct_answer: 'A',
    explanation: null,
    ...overrides,
  }
}

function group(overrides: Partial<EditableGroup> = {}): EditableGroup {
  return {
    id: 'g-1',
    part: 5,
    order_index: 0,
    audio_url: null,
    audio_duration_seconds: null,
    image_url: null,
    audio_path: null,
    image_path: null,
    passages: [],
    transcript: null,
    dictation_template: null,
    questions: [question(), question({ id: 'q-2', question_no: 102, correct_answer: 'B' })],
    ...overrides,
  }
}

const clone = (g: EditableGroup): EditableGroup => structuredClone(g)

check(!isGroupDirty(group(), clone(group())), 'ĐỐI CHỨNG: hai bản giống hệt → KHÔNG bẩn')
check(
  changedQuestionIds(group(), clone(group())).length === 0,
  'ĐỐI CHỨNG: hai bản giống hệt → không câu nào đổi',
)
check(!answerChanged(group(), clone(group())), 'ĐỐI CHỨNG: hai bản giống hệt → đáp án không đổi')

check(normalizeText('') === null, "normalizeText('') → null")
check(normalizeText(null) === null, 'normalizeText(null) → null')
check(normalizeText(' ') === ' ', 'normalizeText KHÔNG trim (khoảng trắng có nghĩa trong passage)')

{
  const draft = clone(group())
  draft.transcript = ''
  check(!isGroupDirty(group(), draft), "gõ transcript rồi xoá sạch ('' vs null) → KHÔNG bẩn")
}
{
  const original = group({ transcript: 'loi bang' })
  const draft = clone(original)
  draft.transcript = ''
  check(isGroupDirty(original, draft), 'ĐỐI CHỨNG: xoá transcript CÓ nội dung → bẩn')
}
{
  const draft = clone(group())
  draft.questions[0].explanation = ''
  check(!isGroupDirty(group(), draft), "explanation '' vs null → KHÔNG bẩn")
}

{
  const draft = clone(group())
  draft.questions[0].option_b = 'b-moi'
  check(isGroupDirty(group(), draft), 'đổi một ký tự trong option_b → bẩn')
  check(
    changedQuestionIds(group(), draft).join(',') === 'q-1',
    'changedQuestionIds trả ĐÚNG một id',
    changedQuestionIds(group(), draft).join(','),
  )
  draft.questions[0].option_b = 'b'
  check(!isGroupDirty(group(), draft), 'hoàn tác về đúng giá trị cũ → hết bẩn')
}

{
  const draft = clone(group())
  draft.questions[1].correct_answer = 'C'
  check(answerChanged(group(), draft), 'đổi correct_answer → answerChanged = true')
  check(isGroupDirty(group(), draft), 'đổi correct_answer → bẩn')
}
{
  const draft = clone(group())
  draft.questions[0].explanation = 'giai thich'
  check(!answerChanged(group(), draft), 'chỉ đổi explanation → answerChanged = false')
  check(isGroupDirty(group(), draft), 'ĐỐI CHỨNG: chỉ đổi explanation VẪN bẩn')
}

{
  const draft = clone(group())
  draft.passages = ['', '', '']
  check(!isGroupDirty(group(), draft), 'ba ô passage trống → KHÔNG bẩn (mảng rỗng vs rỗng)')
  check(normalizeGroup(draft).passages.length === 0, 'chuẩn hoá cắt ô rỗng ở cuối')
}
{
  const draft = clone(group())
  draft.passages = ['doan mot', '', '']
  check(isGroupDirty(group(), draft), 'thêm một đoạn văn → bẩn')
  check(
    normalizeGroup(draft).passages.length === 1,
    'chuẩn hoá giữ đúng một đoạn',
    String(normalizeGroup(draft).passages.length),
  )
}
{
  const draft = clone(group({ passages: ['mot', '', 'ba'] }))
  check(
    normalizeGroup(draft).passages.length === 3,
    'chuẩn hoá KHÔNG cắt ô rỗng ở GIỮA (dồn chỗ là đổi nghĩa)',
    String(normalizeGroup(draft).passages.length),
  )
}

{
  const original = group({ part: 2, audio_url: 'e/cu.mp3', audio_duration_seconds: 10 })
  const draft = clone(original)
  draft.audio_url = 'e/moi.mp3'
  draft.audio_duration_seconds = 12
  check(isGroupDirty(original, draft), 'thay audio → bẩn')

  const removed = clone(original)
  removed.audio_url = null
  removed.audio_duration_seconds = null
  check(isGroupDirty(original, removed), 'xoá audio → bẩn')
}
{
  const draft = clone(group())
  draft.image_path = '/storage/v1/xyz?token=khac'
  draft.audio_path = '/storage/v1/abc?token=khac'
  check(!isGroupDirty(group(), draft), 'đổi signed URL xem → KHÔNG bẩn (không phải nội dung đề)')
}
{
  const draft = clone(group())
  draft.image_url = 'e/anh-moi.png'
  check(isGroupDirty(group(), draft), 'ĐỐI CHỨNG: đổi image_url (path thật) → bẩn')
}

{
  const draft = clone(group())
  draft.dictation_template = ''
  check(!isGroupDirty(group(), draft), "dictation_template '' vs null → KHÔNG bẩn (cùng quy ước transcript)")
}
{
  const original = group({ dictation_template: 'The [meeting] was moved.' })
  const draft = clone(original)
  draft.dictation_template = ''
  check(isGroupDirty(original, draft), 'ĐỐI CHỨNG: xoá dictation_template CÓ nội dung → bẩn')
}
{
  const draft = clone(group())
  draft.dictation_template = 'The [meeting] was moved.'
  check(isGroupDirty(group(), draft), 'thêm dictation_template mới → bẩn')
}

{
  const draft = clone(group())
  draft.questions[0].question_text = ''
  const sent = normalizeGroup(draft)
  check(
    sent.questions[0].question_text === null,
    "normalizeGroup biến '' thành null trước khi gửi lên server",
  )
}

check(visiblePassageSlots([]) === 0, 'không đoạn nào → 0 ô (chỉ còn nút +)')
check(visiblePassageSlots(['a']) === 1, 'một đoạn → 1 ô')
check(visiblePassageSlots(['', '', '']) === 0, 'ba ô rỗng → 0 ô')
check(
  visiblePassageSlots(['a', '', 'c']) === 3,
  'ĐOẠN 2 RỖNG mà đoạn 3 có nội dung → 3 ô (đếm VỊ TRÍ, không đếm SỐ)',
  String(visiblePassageSlots(['a', '', 'c'])),
)
check(visiblePassageSlots([], 2) === 2, 'GV bấm + hai lần → 2 ô dù chưa gõ gì')
check(visiblePassageSlots(['a', 'b'], 1) === 2, 'đã có 2 đoạn thì không co lại vì opened nhỏ hơn')
check(visiblePassageSlots(['a', 'b', 'c'], 9) === 3, 'không vượt trần 3 ô')

const stripComments = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1')

{
  const src = stripComments(
    readFileSync(new URL('../src/features/teacher/edit/use-exam-editor.ts', import.meta.url), 'utf8'),
  )
  const onSuccess = src.slice(src.indexOf('onSuccess:'), src.indexOf('const regrade'))

  check(onSuccess.length > 50, 'guard: tìm được khối onSuccess của mutation lưu')
  check(
    !onSuccess.includes('drafts.get('),
    'GUARD: onSuccess KHÔNG đọc lại drafts — bản đã lưu phải đi theo kết quả mutation',
  )
  check(
    /mutationFn[\s\S]*?return \{[^}]*sent[^}]*\}/.test(src),
    'GUARD: mutationFn trả về ĐÚNG bản nháp nó đã gửi (`sent`)',
  )
  check(
    onSuccess.includes('!== sent'),
    'GUARD: chỉ xoá nháp khi nháp VẪN là bản vừa gửi (gõ tiếp thì giữ lại)',
  )
  check(
    onSuccess.includes('setQueryData'),
    'ĐỐI CHỨNG: khối cắt ra đúng là onSuccess (có setQueryData)',
  )
}

{
  const src = stripComments(
    readFileSync(
      new URL('../src/features/teacher/edit/components/group-media-panel.tsx', import.meta.url),
      'utf8',
    ),
  )
  const srcAttrs = [...src.matchAll(/src=\{([^}]*)\}/g)].map((m) => m[1].trim())

  check(srcAttrs.length === 2, 'guard: tìm được cả hai thuộc tính src (audio + ảnh)', String(srcAttrs.length))
  check(
    srcAttrs.length > 0 && srcAttrs.every((a) => a.includes('mediaUrl(')),
    'GUARD: mọi src của media đều đi qua mediaUrl()',
    srcAttrs.join(' | '),
  )
  check(
    !/src=\{\s*group\.(audio|image)_path\s*\}/.test(src),
    'GUARD: không nhét thẳng group.*_path vào src',
  )
}

check(harnessCountsFailures(), 'TỰ KIỂM: harness đếm được FAIL')

process.exit(h.summary('luật dirty-state đúng'))
