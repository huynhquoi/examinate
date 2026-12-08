import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildFakeTape } from './lib/audio-cut/build-fake-tape.ts'
import { detectSilences } from './lib/audio-cut/detect-silences.ts'
import { probeAudioDurationSeconds } from './lib/exam-import/probe-audio-duration.ts'
import { detectSilencesInPcm } from '../src/features/teacher/import/audio-cut/detect-silences-in-pcm.ts'
import {
  Mp3ParseError,
  parseMp3Frames,
  sliceMp3,
  totalSeconds,
} from '../src/features/teacher/import/audio-cut/slice-mp3.ts'
import { expectedAudioFiles, proposeCues } from '../src/lib/audio-cut/propose-cues.ts'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

const work = join(tmpdir(), `examinate-browser-cut-${process.pid}`)
rmSync(work, { recursive: true, force: true })
mkdirSync(work, { recursive: true })

function pcmFromWav(wav: Uint8Array): { samples: Float32Array; sampleRate: number } {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  const sampleRate = view.getUint32(24, true)
  const dataBytes = view.getUint32(40, true)
  const n = dataBytes / 2
  const samples = new Float32Array(n)
  for (let i = 0; i < n; i++) samples[i] = view.getInt16(44 + i * 2, true) / 32768
  return { samples, sampleRate }
}

try {
  const tape = buildFakeTape()
  const wavPath = join(work, 'bang.wav')
  writeFileSync(wavPath, tape.wav)
  const { samples, sampleRate } = pcmFromWav(tape.wav)

  console.log('\n══ dò khoảng nghỉ trên PCM ══')
  const pcmSilences = detectSilencesInPcm(samples, sampleRate)
  check(pcmSilences.length === 100, 'đếm ĐÚNG 100 khoảng nghỉ = số câu Listening', String(pcmSilences.length))

  const ffmpegSilences = detectSilences(wavPath)
  check(
    pcmSilences.length === ffmpegSilences.length,
    'PARITY: cùng số khoảng nghỉ với bộ dò ffmpeg của CLI',
    `PCM ${pcmSilences.length} vs ffmpeg ${ffmpegSilences.length}`,
  )
  const worstEnd = Math.max(...pcmSilences.map((s, i) => Math.abs(s.end - ffmpegSilences[i].end)))
  check(worstEnd < 0.1, 'PARITY: mốc cuối khoảng nghỉ khớp nhau (< 0.1s)', `lệch ${worstEnd.toFixed(3)}s`)

  console.log('\n══ khoảng lặng tới hết file ══')
  {
    const trailing = new Float32Array(sampleRate * 10)
    for (let i = 0; i < sampleRate * 2; i++) trailing[i] = 0.5
    const got = detectSilencesInPcm(trailing, sampleRate)
    check(got.length === 1, 'vẫn đếm được khoảng lặng chạy tới EOF', String(got.length))
    check(Math.abs(got[0].end - 10) < 0.05, 'và đóng đúng ở cuối file', got[0]?.end.toFixed(2) ?? '')
  }

  console.log('\n══ bóc frame MP3 ══')
  const mp3Path = join(work, 'bang.mp3')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wavPath, '-ac', '1', '-b:a', '64k', mp3Path])
  const mp3 = new Uint8Array(readFileSync(mp3Path))
  const frames = parseMp3Frames(mp3)
  const realSeconds = probeAudioDurationSeconds(mp3Path)

  check(frames.length > 0, 'tìm được frame', `${frames.length} frame`)
  check(
    Math.abs(totalSeconds(frames) - realSeconds) < 1.5,
    'tổng độ dài theo frame khớp ffprobe',
    `frame ${totalSeconds(frames).toFixed(1)}s vs ffprobe ${realSeconds}s`,
  )

  console.log('\n══ file không phải MP3 ══')
  {
    let msg = ''
    try {
      parseMp3Frames(new TextEncoder().encode('day khong phai mp3, chi la van ban thuan'))
    } catch (e) {
      msg = e instanceof Mp3ParseError ? e.message : `SAI LOẠI LỖI: ${String(e)}`
    }
    check(msg.includes('Không tìm thấy frame MP3'), 'ném Mp3ParseError', msg.slice(0, 45))
    check(msg.includes('npm run cut:audio'), 'và chỉ đường dùng CLI cho .m4a/.wav')
  }

  console.log('\n══ lát MP3 rồi đo lại ══')
  {
    const groups = buildValidExamFixture().groups
    const names = expectedAudioFiles(groups)
    const proposal = proposeCues(names, groups, pcmSilences, totalSeconds(frames))
    check(proposal.method === 'counted', 'mốc SUY RA từ cấu trúc', proposal.method)

    const picks = [0, 5, 6, 30, 31, 43, 44, 53]
    let worstDrift = 0
    for (const i of picks) {
      const cue = proposal.cues[i]
      const { blob, seconds } = sliceMp3(mp3, frames, cue.startSeconds, cue.endSeconds)
      const out = join(work, cue.file)
      writeFileSync(out, new Uint8Array(await blob.arrayBuffer()))
      const probed = probeAudioDurationSeconds(out)
      worstDrift = Math.max(worstDrift, Math.abs(probed - seconds))
    }
    check(worstDrift < 1.5, 'mọi đoạn lát ra PHÁT ĐƯỢC và đúng độ dài (ffprobe)', `lệch ${worstDrift.toFixed(2)}s`)

    const first = sliceMp3(mp3, frames, proposal.cues[0].startSeconds, proposal.cues[0].endSeconds)
    check(first.blob.type === 'audio/mpeg', 'blob mang type audio/mpeg', first.blob.type)
    check(first.blob.size > 1000, 'blob có nội dung thật', `${first.blob.size} byte`)

    const p1 = sliceMp3(mp3, frames, proposal.cues[0].startSeconds, proposal.cues[0].endSeconds).seconds
    const p3 = sliceMp3(mp3, frames, proposal.cues[31].startSeconds, proposal.cues[31].endSeconds).seconds
    check(p3 > p1 * 2, `đoạn Part 3 (${p3.toFixed(0)}s) dài hơn hẳn Part 1 (${p1.toFixed(0)}s)`)

    const covered = proposal.cues.reduce((n, c) => n + (c.endSeconds - c.startSeconds), 0)
    check(
      Math.abs(covered - totalSeconds(frames)) < 1,
      'các đoạn phủ KÍN cả băng, không hở khúc nào',
      `phủ ${covered.toFixed(1)}s / ${totalSeconds(frames).toFixed(1)}s`,
    )
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  rmSync(work, { recursive: true, force: true })
}

process.exit(h.summary('cắt băng phía browser đúng'))
