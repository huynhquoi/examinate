import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildFakeTape, DEFAULT_TAPE, REALISTIC_TAPE } from './lib/audio-cut/build-fake-tape.ts'
import {
  EXPECTED_SEGMENTS,
  formatTimecode,
  parseCueSheet,
  parseTimecode,
  serializeCueSheet,
  type Silence,
} from '../src/lib/audio-cut/cue-sheet.ts'
import { cutSegments, driftedSegments } from './lib/audio-cut/cut-segments.ts'
import { detectSilences, parseSilenceLog } from './lib/audio-cut/detect-silences.ts'
import { mergeSplitSilences } from '../src/lib/audio-cut/merge-split-silences.ts'
import {
  expectedAudioFiles,
  FINE_SILENCE_SECONDS,
  lastQuestionOfEachGroup,
  proposeCues,
} from '../src/lib/audio-cut/propose-cues.ts'
import { validateCueSheet } from '../src/lib/audio-cut/validate-cue-sheet.ts'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { probeAudioDurationSeconds } from './lib/exam-import/probe-audio-duration.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

const work = join(tmpdir(), `examinate-audio-cut-${process.pid}`)
rmSync(work, { recursive: true, force: true })
mkdirSync(work, { recursive: true })

try {
  const groups = buildValidExamFixture().groups
  const files = expectedAudioFiles(groups)

  console.log('\n══ biên suy ra từ hằng số ══')
  {
    const last = lastQuestionOfEachGroup()
    check(last.length === EXPECTED_SEGMENTS, `${EXPECTED_SEGMENTS} nhóm Listening`, String(last.length))
    check(last[last.length - 1] === 100, 'nhóm cuối kết ở câu 100', String(last[last.length - 1]))
    check(last.slice(0, 6).join(',') === '1,2,3,4,5,6', 'Part 1: mỗi câu một nhóm', last.slice(0, 6).join(','))
    check(last[6] === 7 && last[30] === 31, 'Part 2: câu 7→31 mỗi câu một nhóm', `${last[6]}..${last[30]}`)
    check(last[31] === 34 && last[32] === 37, 'Part 3: biên sau câu 34, 37…', `${last[31]}, ${last[32]}`)
    check(last[44] === 73 && last[45] === 76, 'Part 4: biên sau câu 73, 76…', `${last[44]}, ${last[45]}`)
  }

  console.log('\n══ tên file lấy từ Excel ══')
  {
    check(files.length === EXPECTED_SEGMENTS, `${EXPECTED_SEGMENTS} tên file`, String(files.length))
    check(new Set(files).size === files.length, 'không tên nào trùng')
    const missing = groups.map((g) => ({ ...g }))
    missing.find((g) => g.part === 3)!.audioFile = null
    let threw = ''
    try {
      expectedAudioFiles(missing)
    } catch (e) {
      threw = e instanceof Error ? e.message : String(e)
    }
    check(threw.includes('chưa có audio_file'), 'thiếu audio_file trong Excel → CHẶN', threw.slice(0, 55))
  }

  console.log('\n══ mốc thời gian ══')
  {
    check(formatTimecode(95.44) === '1:35.4', 'định dạng 95.44 → 1:35.4', formatTimecode(95.44))
    check(Math.abs(parseTimecode('1:35.4') - 95.4) < 0.01, 'đọc lại 1:35.4 → 95.4')
    check(Math.abs(parseTimecode('95.4') - 95.4) < 0.01, 'đọc được cả dạng giây thô')
    check(Math.abs(parseTimecode('1:02:03.5') - 3723.5) < 0.01, 'đọc được cả giờ:phút:giây')
    const log = 'silence_start: 12.5\nsilence_end: 20.1 | silence_duration: 7.6\nsilence_start: -0.02\nsilence_end: 3 | silence_duration: 3.02'
    const parsed = parseSilenceLog(log)
    check(parsed.length === 2, 'bóc được 2 khoảng lặng từ log', String(parsed.length))
    check(parsed[1].start === 0, 'silence_start âm bị kẹp về 0', String(parsed[1].start))
  }

  console.log('\n══ dò trên băng giả ══')
  const tape = buildFakeTape()
  const tapePath = join(work, 'bang.wav')
  writeFileSync(tapePath, tape.wav)
  const silences = detectSilences(tapePath)
  check(silences.length === 100, 'dò được ĐÚNG 100 khoảng nghỉ = số câu Listening', String(silences.length))

  const proposal = proposeCues(files, groups, silences, tape.totalSeconds)
  check(proposal.method === 'counted', 'đủ 100 → SUY RA từ cấu trúc, không phỏng đoán', proposal.method)
  check(proposal.cues.length === EXPECTED_SEGMENTS, `đề xuất ${EXPECTED_SEGMENTS} đoạn`, String(proposal.cues.length))

  const worst = Math.max(
    ...proposal.cues.slice(1).map((c, i) => Math.abs(c.startSeconds - tape.boundaries[i])),
  )
  check(worst < 0.3, 'mọi mốc khớp mốc ĐÚNG (sai < 0.3s)', `lệch nhiều nhất ${worst.toFixed(3)}s`)

  const firstPause = DEFAULT_TAPE.questionSpeech + DEFAULT_TAPE.answerPause
  check(
    Math.abs(proposal.cues[0].endSeconds - firstPause) < 0.3,
    `đoạn 1 dài ${firstPause}s = tiếng nói + khoảng nghỉ (nghỉ nằm TRONG file)`,
    proposal.cues[0].endSeconds.toFixed(2),
  )

  console.log('\n══ băng giống ETS thật ══')
  {
    const real = buildFakeTape(REALISTIC_TAPE)
    const realPath = join(work, 'bang-that.wav')
    writeFileSync(realPath, real.wav)
    const raw = detectSilences(realPath)

    check(raw.length > 100, 'dò THÔ ra NHIỀU HƠN 100 (đúng như băng thật)', `${raw.length}`)
    const merged = mergeSplitSilences(raw)
    check(
      merged.length === 101,
      'gộp mẩu xướng số → còn 101 = 100 câu + 1 nghỉ trong directions',
      String(merged.length),
    )

    const fine = detectSilences(realPath, undefined, FINE_SILENCE_SECONDS)
    const p = proposeCues(files, groups, raw, real.totalSeconds, undefined, fine)
    check(p.method === 'counted', 'ĐẾM NGƯỢC từ cuối → SUY RA được từ cấu trúc', p.method)
    check(p.pauseCount === 100, 'lấy đúng 100 khoảng nghỉ cuối', String(p.pauseCount))

    check(
      Math.abs(p.startSeconds - real.firstQuestionAt) < 0.5,
      'file 1 bắt đầu ĐÚNG chỗ câu 1 (khoảng lặng mịn cuối trước khoảng nghỉ câu 1)',
      `${p.startSeconds.toFixed(1)}s vs mốc đúng ${real.firstQuestionAt.toFixed(1)}s`,
    )
    check(
      p.cues[0].startSeconds > 0,
      'ĐỐI CHỨNG: đoạn 1 KHÔNG còn bắt đầu ở 0',
      `${p.cues[0].startSeconds.toFixed(1)}s`,
    )
    check(
      p.droppedHeadSeconds > 0,
      'nói ra bao nhiêu giây đầu băng bị bỏ',
      `${p.droppedHeadSeconds.toFixed(1)}s`,
    )
    const worstReal = Math.max(
      ...p.cues.slice(1).map((c, i) => Math.abs(c.startSeconds - real.boundaries[i])),
    )
    check(worstReal < 0.5, 'mọi biên vẫn khớp mốc ĐÚNG', `lệch nhiều nhất ${worstReal.toFixed(3)}s`)

    check(
      raw.length > 101,
      'ĐỐI CHỨNG: chưa gộp thì số khoảng lặng NHIỀU HƠN 101 — 100 cuối sẽ lấy nhầm',
      `${raw.length} thô vs ${merged.length} đã gộp`,
    )
    check(
      raw.slice(-100)[0].end !== merged.slice(-100)[0].end,
      'ĐỐI CHỨNG: 100 khoảng cuối của bản THÔ khác bản đã gộp (nên phép gộp là bắt buộc)',
    )

    const noFine = proposeCues(files, groups, raw, real.totalSeconds)
    check(
      noFine.startSeconds < p.startSeconds,
      'thiếu danh sách mịn → lùi về mốc AN TOÀN, không đoán',
      `${noFine.startSeconds.toFixed(1)}s < ${p.startSeconds.toFixed(1)}s`,
    )
    check(
      noFine.cues[0].endSeconds - noFine.cues[0].startSeconds >
        p.cues[0].endSeconds - p.cues[0].startSeconds,
      'ĐỐI CHỨNG: mốc an toàn cho file 1 DÀI HƠN (ôm thêm directions) — sai về phía vô hại',
    )

    const manual = proposeCues(files, groups, raw, real.totalSeconds, 0, fine)
    check(manual.method === 'counted', 'GV đặt mốc tay → vẫn counted', manual.method)
    check(manual.startSeconds === 0, 'mốc GV đặt THẮNG mốc suy ra', `${manual.startSeconds}s`)
    check(
      manual.cues[0].endSeconds - manual.cues[0].startSeconds >
        p.cues[0].endSeconds - p.cues[0].startSeconds,
      'ĐỐI CHỨNG: đặt tay về 0 thì đoạn 1 DÀI HƠN (ôm lại directions)',
      `${(manual.cues[0].endSeconds - manual.cues[0].startSeconds).toFixed(1)}s > ` +
        `${(p.cues[0].endSeconds - p.cues[0].startSeconds).toFixed(1)}s`,
    )
  }

  console.log('\n══ ĐỐI CHỨNG: dò ra số khác 100 ══')
  {
    const tooFew = proposeCues(files, groups, silences.slice(0, 40), tape.totalSeconds)
    check(tooFew.method === 'guessed', 'tự nhận là PHỎNG ĐOÁN', tooFew.method)
    check(tooFew.note.includes('PHỎNG ĐOÁN'), 'và NÓI RA trong ghi chú')
    check(tooFew.cues.length === EXPECTED_SEGMENTS, 'vẫn ghi đủ dòng để GV sửa', String(tooFew.cues.length))
  }

  console.log('\n══ ĐỐI CHỨNG: khoảng lặng rác Ở HAI ĐẦU — không phụ thuộc totalSeconds ══')
  {
    const headJunk: Silence = { start: 5, end: 8, duration: 3 }
    const real: Silence[] = Array.from({ length: 100 }, (_, i) => {
      const end = 20 + i * 20
      return { start: end - 5, end, duration: 5 }
    })
    const tailJunk: Silence = { start: 2010, end: 2014, duration: 4 }
    const totalSeconds = tailJunk.end + 5000

    const fixed = proposeCues(files, groups, [headJunk, ...real, tailJunk], totalSeconds)
    check(fixed.method === 'counted', 'vẫn SUY RA từ cấu trúc, không rơi về phỏng đoán', fixed.method)
    check(fixed.pauseCount === 100, 'vẫn đếm đúng 100 khoảng nghỉ THẬT', String(fixed.pauseCount))
    check(
      fixed.note.includes('CUỐI băng'),
      'ghi chú NÓI RA đã bỏ khoảng rác ở cuối băng',
      fixed.note.slice(0, 100),
    )
    check(
      Math.abs(fixed.cues[0].endSeconds - real[0].end) < 0.01,
      'biên câu 1/câu 2 lấy ĐÚNG khoảng nghỉ câu 1 — không lấy nhầm sang câu 2',
      `lấy ${fixed.cues[0].endSeconds}, đúng phải là ${real[0].end}`,
    )
    check(
      Math.abs(fixed.cues[1].endSeconds - real[1].end) < 0.01,
      'biên câu 2/câu 3 cũng đúng theo',
      `lấy ${fixed.cues[1].endSeconds}, đúng phải là ${real[1].end}`,
    )
    const lastGroupStart = lastQuestionOfEachGroup().slice(0, -1).length - 1
    check(
      Math.abs(fixed.cues[lastGroupStart].endSeconds - real[96].end) < 0.01,
      'nhóm cuối (98-100) bắt đầu ĐÚNG sau câu 97 — không bắt từ câu 99',
      `lấy ${fixed.cues[lastGroupStart].endSeconds}, đúng phải là ${real[96].end}`,
    )
  }

  console.log('\n══ cue sheet đi vòng ══')
  {
    const round = parseCueSheet(serializeCueSheet(proposal.cues))
    check(round.length === proposal.cues.length, 'đọc lại đủ dòng', String(round.length))
    check(round[7].file === proposal.cues[7].file, 'giữ đúng tên file')
    check(Math.abs(round[7].startSeconds - proposal.cues[7].startSeconds) < 0.1, 'giữ đúng mốc')
  }

  console.log('\n══ cue sheet hỏng → CHẶN ══')
  {
    const clean = validateCueSheet(proposal.cues, files, tape.totalSeconds)
    check(clean.length === 0, 'ĐỐI CHỨNG: cue sheet đúng → 0 lỗi', clean.map((i) => i.message).join(' | ').slice(0, 70))

    const gap = proposal.cues.map((c) => ({ ...c }))
    gap[5].endSeconds -= 4
    const gapIssues = validateCueSheet(gap, files, tape.totalSeconds)
    check(
      gapIssues.some((i) => i.message.includes('HỞ')),
      'HỞ giữa hai đoạn → lỗi (khúc băng đó sẽ mất)',
      gapIssues[0]?.message.slice(0, 60) ?? '',
    )

    const overlap = proposal.cues.map((c) => ({ ...c }))
    overlap[5].endSeconds += 4
    check(
      validateCueSheet(overlap, files, tape.totalSeconds).some((i) => i.message.includes('TRÙNG')),
      'TRÙNG lên nhau → lỗi (nghe lại hai lần)',
    )

    const renamed = proposal.cues.map((c) => ({ ...c }))
    renamed[3] = { ...renamed[3], file: 'ten-tu-dat.mp3' }
    check(
      validateCueSheet(renamed, files, tape.totalSeconds).some((i) => i.message.includes('lệch Excel')),
      'tên file lệch Excel → lỗi (import sẽ báo không tìm thấy file)',
    )

    check(
      validateCueSheet(proposal.cues.slice(0, 50), files, tape.totalSeconds).some((i) =>
        i.message.includes(`cần đúng ${EXPECTED_SEGMENTS}`),
      ),
      'thiếu dòng → lỗi',
    )

    const backwards = proposal.cues.map((c) => ({ ...c }))
    backwards[9] = { ...backwards[9], endSeconds: backwards[9].startSeconds - 1 }
    check(
      validateCueSheet(backwards, files, tape.totalSeconds).some((i) => i.message.includes('phải LỚN HƠN')),
      'ket_thuc trước bat_dau → lỗi',
    )
  }

  console.log('\n══ cắt thật rồi đo lại ══')
  {
    const outDir = join(work, 'media')
    const results = cutSegments(tapePath, proposal.cues, outDir)
    check(results.length === EXPECTED_SEGMENTS, `cắt ra ${EXPECTED_SEGMENTS} file`, String(results.length))

    const onDisk = readdirSync(outDir)
    check(onDisk.length === EXPECTED_SEGMENTS, 'đủ file trên đĩa', String(onDisk.length))
    check(
      files.every((f) => existsSync(join(outDir, f))),
      'mọi tên file Excel khai đều CÓ trên đĩa',
    )
    check(driftedSegments(results).length === 0, 'không file nào lệch độ dài khỏi mốc',
      driftedSegments(results).map((d) => d.file).join(',').slice(0, 50))

    const p1 = results[0].actualSeconds
    const p3 = results[31].actualSeconds
    check(p3 > p1 * 2, `đoạn Part 3 (${p3}s) dài hơn hẳn Part 1 (${p1}s)`, `${p1} vs ${p3}`)

    const info = execFileSync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0',
        join(outDir, files[0])],
      { encoding: 'utf8' },
    ).trim()
    check(info === '1', 'file ra là MONO (§6)', info)
    check(probeAudioDurationSeconds(join(outDir, files[0])) > 0, 'file ra đọc được bằng ffprobe')
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  rmSync(work, { recursive: true, force: true })
}

process.exit(h.summary('cắt audio Listening đúng'))
