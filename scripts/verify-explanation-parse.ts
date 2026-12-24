import {
  mergeGroupVocab, mergePassageTranslations, parseExplanation, type ParsedExplanation,
} from '../src/features/result/explanation-parse.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

// Every fixture below is invented; no exam text lives in the repo.
const MIXED = [
  'Dịch câu hỏi: Where is the cat sleeping?',
  '(A) On the sofa.',
  '(B) Under the table.',
  'Giải thích: The speaker mentions the sofa near the window.',
  '- (A) Đúng. Nằm trên ghế.',
  'Paraphrasing: near the window → by the glass.',
  'Căn cứ: "The cat is curled up on the sofa."',
  'Dịch bài đọc 1 (AI dịch):',
  'Dòng một của bản dịch.',
  'Dòng hai của bản dịch.',
  '',
  'Từ vựng (AI soạn):',
  '▪ curl (v · B1) US /kɝːl/, UK /kɜːl/: cuộn tròn',
  'Ví dụ: The cat curls up on the sofa. (Con mèo cuộn tròn trên ghế.)',
  'Cụm từ: curl up (cuộn mình); curl hair (uốn tóc)',
  'Đồng nghĩa: coil (cuộn)',
  'Mẹo TOEIC: Hay đi với up.',
  '',
  '▪ sofa (n · B1) /ˈsoʊfə/: ghế sô-pha',
  'Ví dụ: A sofa stands by the window.',
  'Dòng lạ không nhãn trong mục từ.',
].join('\n')

const allLines = (p: ParsedExplanation): string[] => [
  ...p.lines.map((l) => l.text),
  ...p.evidence,
  ...(p.questionTranslation?.split('\n') ?? []),
  ...p.passageTranslations.flatMap((t) => [t.label, ...t.text.split('\n')]),
  ...p.vocab.flatMap((v) => [v.word, v.meaning, v.example ?? '', v.exampleVi ?? '', ...(v.collocations ?? []), v.synonyms ?? '', v.antonyms ?? '', v.family ?? '', v.tip ?? '', ...(v.rest ?? [])]),
]
const blob = (p: ParsedExplanation) => allLines(p).join('\n')
// Order-independent: each input line (minus its label) must have its content somewhere in the output.
const lostLines = (raw: string, p: ParsedExplanation) => {
  const out = blob(p).replace(/\s+/g, ' ')
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.replace(/^(▪\s*|[-*]\s+|(?:Dịch[^:]*|Giải thích[^:]*|Căn cứ|Từ vựng[^:]*|Ví dụ|Cụm từ|Đồng nghĩa|Trái nghĩa|Họ từ|Mẹo TOEIC)\s*:\s*)/, ''))
    .filter((l) => l !== '')
    .filter((l) => !out.includes(l.split(/\s*[(/:;·]\s*/)[0].replace(/\s+/g, ' ').slice(0, 20)))
}

console.log('══ nhiều mục ══')
{
  const p = parseExplanation(MIXED)
  want(p.questionTranslation?.split('\n').length === 3, 'dịch câu hỏi gồm cả các lựa chọn', String(p.questionTranslation))
  want(p.evidence.length === 1 && p.evidence[0].startsWith('"The cat'), 'căn cứ là một dòng trích dẫn')
  want(p.passageTranslations.length === 1 && p.passageTranslations[0].text.split('\n').length === 2, 'bản dịch bài đọc nhiều dòng', p.passageTranslations[0]?.label)
  want(p.lines.some((l) => l.text.startsWith('Paraphrasing:')), 'dòng không nhãn sau Giải thích vẫn ở hộp giải thích')
  want(p.lines.some((l) => l.text.startsWith('- (A) Đúng')) && p.lines[0].text.startsWith('The speaker'), 'giữ thứ tự dòng giải thích')
  want(lostLines(MIXED, p).length === 0, 'không mất dòng nào', lostLines(MIXED, p).join(' | '))
}

console.log('══ từ vựng chi tiết ══')
{
  const p = parseExplanation(MIXED)
  const [curl, sofa] = p.vocab
  want(p.vocab.length === 2, 'hai mục từ', String(p.vocab.length))
  want(curl.word === 'curl' && curl.pos === 'v' && curl.level === 'B1', 'từ, loại từ, cấp độ')
  want(curl.ipaUs === 'kɝːl' && curl.ipaUk === 'kɜːl', 'phiên âm US/UK')
  want(curl.meaning === 'cuộn tròn', 'nghĩa')
  want(curl.example === 'The cat curls up on the sofa.' && curl.exampleVi === 'Con mèo cuộn tròn trên ghế.', 'ví dụ + bản dịch')
  want(curl.collocations?.length === 2 && curl.collocations[0] === 'curl up (cuộn mình)', 'cụm từ tách theo dấu chấm phẩy')
  want(curl.synonyms === 'coil (cuộn)' && curl.tip === 'Hay đi với up.', 'đồng nghĩa + mẹo')
  want(sofa.ipaUs === 'ˈsoʊfə' && sofa.example === 'A sofa stands by the window.' && sofa.exampleVi === undefined, 'một phiên âm, ví dụ không có bản dịch')
  want(sofa.rest?.[0] === 'Dòng lạ không nhãn trong mục từ.', 'dòng lạ trong mục từ được giữ')
}

console.log('══ nhãn có ghi chú (AI soạn) ══')
{
  const AI = [
    'Dịch: Một người đang tưới cây.',
    '(A) Anh ấy đang tưới cây.',
    'Giải thích (AI soạn): Tranh có một người cầm bình tưới.',
    '- (A) Đúng. Khớp hành động.',
    'Căn cứ: "watering the plants"',
    'Từ vựng (AI soạn):',
    '▪ water (v · A2) /ˈwɔːtər/: tưới',
    'Ví dụ: She waters the shop plants (cây trong cửa hàng (ở quầy) của cô ấy)',
  ].join('\n')
  const p = parseExplanation(AI)
  want(p.questionTranslation === 'Một người đang tưới cây.\n(A) Anh ấy đang tưới cây.', 'giải thích AI không lọt vào bản dịch câu', String(p.questionTranslation))
  want(p.lines[0]?.text === 'Tranh có một người cầm bình tưới.' && p.lines[1]?.kind === 'answer', 'giải thích AI vào hộp giải thích, bỏ nhãn')
  want(p.explanationNote === 'AI soạn' && parseExplanation('Giải thích: x').explanationNote === null, 'ghi chú nhãn giải thích')
  want(p.vocab[0]?.note === 'AI soạn' && parseExplanation('Từ vựng: dig: đào').vocab[0]?.note === undefined, 'ghi chú nhãn từ vựng gắn vào từng mục')
  want(p.vocab[0]?.example === 'She waters the shop plants' && p.vocab[0]?.exampleVi === 'cây trong cửa hàng (ở quầy) của cô ấy', 'bản dịch ví dụ có ngoặc lồng')
  want(lostLines(AI, p).length === 0, 'không mất dòng nào', lostLines(AI, p).join(' | '))
}

console.log('══ tách bản dịch ví dụ ══')
{
  const ex = (line: string) => parseExplanation(`Từ vựng:\n▪ add (v · A1) /æd/: thêm\nVí dụ: ${line}`).vocab[0]
  const tail = ex('Add notes to "Plans." (Thêm ghi chú vào "Plans" (Kế hoạch), nhé.)')
  want(tail.example === 'Add notes to "Plans."' && tail.exampleVi === 'Thêm ghi chú vào "Plans" (Kế hoạch), nhé.', 'chữ sau ngoặc lồng vẫn thuộc bản dịch')
  const open = ex('Add it (no closing')
  want(open.example === 'Add it (no closing' && open.exampleVi === undefined, 'thiếu ngoặc đóng: giữ nguyên ví dụ')
  const only = ex('(Chỉ có bản dịch)')
  want(only.example === '(Chỉ có bản dịch)' && only.exampleVi === undefined, 'không có câu tiếng Anh: giữ nguyên ví dụ')
  const extra = ex('Add it) now (Thêm nó vào)')
  want(extra.example === 'Add it) now' && extra.exampleVi === 'Thêm nó vào', 'ngoặc lẻ trong câu tiếng Anh')
}

console.log('══ từ vựng đơn giản ══')
{
  const dot = parseExplanation('Giải thích: Ngắn.\nTừ vựng: fix = sửa · sweep = quét · walkway = lối đi')
  want(dot.vocab.map((v) => `${v.word}=${v.meaning}`).join() === 'fix=sửa,sweep=quét,walkway=lối đi', 'tách theo " · "')
  const semi = parseExplanation('Từ vựng: disappointing: đáng thất vọng; step in for: làm thay cho ~; ….')
  want(semi.vocab.length === 2 && semi.vocab[1].word === 'step in for' && semi.vocab[1].meaning === 'làm thay cho ~', 'tách theo dấu chấm phẩy, bỏ "…"')
  const single = parseExplanation('Từ vựng: dig: đào.')
  want(single.vocab.length === 1 && single.vocab[0].meaning === 'đào', 'một từ, bỏ dấu chấm cuối')
  const broken = 'Từ vựng: turn on = bật · post = '
  const b = parseExplanation(broken)
  want(b.vocab.length === 0 && b.lines.some((l) => l.text.includes('post =')), 'mục thiếu nghĩa: cả dòng về hộp giải thích', JSON.stringify(b.lines))
}

console.log('══ không nhãn / định dạng cũ ══')
{
  const plain = 'Câu này chọn B vì đúng ngữ pháp.\nDòng hai.'
  const p = parseExplanation(plain)
  want(p.lines.map((l) => l.text).join('\n') === plain && p.vocab.length === 0 && p.evidence.length === 0, 'không nhãn: giữ nguyên văn')
  const ans = parseExplanation('Đáp án (A).\n(A) đúng: Người phụ nữ nhấc túi.\n(B) sai: Không có khăn.\nGiải thích: Thêm ý.')
  want(ans.lines.slice(0, 3).every((l) => l.kind === 'answer') && ans.lines[3].kind === 'text', 'dòng đáp án được nhận diện')
  const empty = parseExplanation('')
  want(empty.lines.length === 0 && parseExplanation(null).vocab.length === 0, 'rỗng / null')
  const part5 = parseExplanation('Giải thích: Chọn từ loại.\nDịch: Một câu dịch.')
  want(part5.questionTranslation === 'Một câu dịch.', '"Dịch:" sau Giải thích là bản dịch câu')
  const dialog = parseExplanation('Dịch hội thoại (AI dịch):\nM: Xin chào.\nW: Chào anh.')
  want(dialog.passageTranslations[0]?.text === 'M: Xin chào.\nW: Chào anh.', 'M:/W: không bị coi là nhãn')
  const crlf = parseExplanation('Giải thích: A.  \r\nCăn cứ: "x"\r\n')
  want(crlf.evidence[0] === '"x"' || crlf.evidence[0] === '"x"\r', 'CRLF không làm hỏng')
}

console.log('══ không mất chữ ══')
{
  const samples = [
    MIXED,
    'Tiêu đề: Thông báo\nNgày: 1/1\nGiải thích: x',
    'Từ vựng (AI soạn):\nDòng không phải mục từ\n▪ run (v · B1) /rʌn/: chạy',
    '*Cấu trúc: S + V.\nDịch: câu.',
    'Từ vựng: dig: đào; lift = nhấc',
  ]
  for (const s of samples) {
    const p = parseExplanation(s)
    const lost = lostLines(s, p)
    want(lost.length === 0, `đủ dòng: "${s.slice(0, 28).replace(/\n/g, '⏎')}…"`, lost.join(' | '))
  }
}

console.log('══ gộp theo nhóm ══')
{
  const shared = 'Dịch bài đọc 1 (AI dịch):\nNội dung dịch chung.\nGiải thích: a'
  const a = parseExplanation(`${shared}\nDịch bài đọc 2 (AI dịch):\nBài hai.`)
  const b = parseExplanation(`${shared}\nDịch bài đọc 2 (AI dịch):\nBài  hai.`)
  const merged = mergePassageTranslations([a.passageTranslations, b.passageTranslations])
  want(merged.length === 2, 'bản dịch giống nhau chỉ hiện một lần (bỏ qua khoảng trắng thừa)', String(merged.length))

  const q1 = parseExplanation('Từ vựng: Run = chạy · jog = chạy bộ')
  const q2 = parseExplanation('Từ vựng (AI soạn):\n▪ run (v · B1) /rʌn/: chạy\nVí dụ: I run daily. (Tôi chạy mỗi ngày.)')
  const vocab = mergeGroupVocab([{ questionId: 'q1', vocab: q1.vocab }, { questionId: 'q2', vocab: q2.vocab }])
  want(vocab.length === 2, 'bỏ trùng theo từ (không phân biệt hoa thường)', vocab.map((v) => v.word).join())
  const run = vocab.find((v) => v.word.toLowerCase() === 'run')
  want(run?.example === 'I run daily.' && run.questionId === 'q2', 'giữ mục đầy đủ nhất và câu nguồn của nó')
}

process.exit(h.summary('explanation-parse'))
