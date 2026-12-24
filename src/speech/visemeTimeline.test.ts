import assert from 'node:assert/strict'
import test from 'node:test'
import { compileTextVisemes } from './textVisemes'
import { alignVisemeTimeline, alignVisemeTimelineToAudio, articulationOnAudio, audioVoicing, textTimeOnAudio, visemeAmount, visemeAt } from './visemeTimeline'

test('stretches the compiled shapes onto the audio that says them', async () => {
  const cues = await compileTextVisemes('你好世界', 'zh-CN')
  assert.ok(cues.length > 0)
  const spans = alignVisemeTimeline(cues, 2)
  assert.equal(spans.length, cues.filter((cue) => cue.duration > 0).length)
  assert.ok(Math.abs(spans.at(-1)!.endsAt - 2) < 1e-9)
  for (let i = 1; i < spans.length; i++) {
    assert.ok(spans[i]!.endsAt > spans[i - 1]!.endsAt)
  }
})

test('the same text keeps its proportions at any audio length', async () => {
  const cues = await compileTextVisemes('hello there', 'en-US')
  const short = alignVisemeTimeline(cues, 1)
  const long = alignVisemeTimeline(cues, 4)
  assert.equal(short.length, long.length)
  for (let i = 0; i < short.length; i++) {
    assert.ok(Math.abs(short[i]!.endsAt * 4 - long[i]!.endsAt) < 1e-6)
    assert.equal(short[i]!.viseme, long[i]!.viseme)
  }
})

test('an unusable timeline degrades to empty rather than to nonsense', () => {
  assert.deepEqual(alignVisemeTimeline([], 2), [])
  assert.deepEqual(
    alignVisemeTimeline([{ viseme: 'open', duration: 0, emphasis: false }], 2),
    [],
  )
  assert.deepEqual(
    alignVisemeTimeline(
      [{ viseme: 'open', duration: 1, emphasis: false }],
      Number.NaN,
    ),
    [],
  )
  assert.equal(visemeAt([], 0.5), null)
})

test('reads the shape playing at a moment and holds the last one at the end', () => {
  const spans = [
    { viseme: 'closed' as const, endsAt: 0.2, emphasis: false },
    { viseme: 'wide' as const, endsAt: 0.5, emphasis: true },
  ]
  assert.equal(visemeAt(spans, 0)?.viseme, 'closed')
  assert.equal(visemeAt(spans, 0.19)?.viseme, 'closed')
  assert.equal(visemeAt(spans, 0.2)?.viseme, 'wide')
  assert.equal(visemeAt(spans, 9)?.viseme, 'wide')
  assert.equal(visemeAt(spans, -1), null)
})

test('emphasis opens the mouth further and never past the bound', () => {
  assert.ok(visemeAmount(0.5, true) > visemeAmount(0.5, false))
  assert.equal(visemeAmount(1, true), 1)
  assert.equal(visemeAmount(-1, false), 0)
})

test('the locale decides how han characters are read', async () => {
  const japanese = await compileTextVisemes('日本語', 'ja-JP')
  const chinese = await compileTextVisemes('日本語', 'zh-CN')
  assert.ok(japanese.length > 0)
  assert.ok(chinese.length > 0)
  assert.notDeepEqual(
    japanese.map((cue) => cue.viseme),
    chinese.map((cue) => cue.viseme),
  )
})

test('keeps conversational pacing and real sentence pauses without audio', async () => {
  const chinese = await compileTextVisemes('你好，世界。再见', 'zh-CN')
  const rests = chinese.filter((cue) => cue.viseme === 'rest')
  assert.ok(rests.some((cue) => cue.duration >= 0.18))
  assert.ok(rests.some((cue) => cue.duration >= 0.32))
  assert.ok(
    chinese.reduce((duration, cue) => duration + cue.duration, 0) >= 1.65,
  )

  const english = await compileTextVisemes('Hello. There', 'en-US')
  assert.ok(
    english.some((cue) => cue.viseme === 'rest' && cue.duration >= 0.32),
    'ASCII full stops are sentence boundaries too',
  )
})

function utterance(parts: readonly [boolean, number][], rate = 16_000): Float32Array {
  const total = parts.reduce((sum, [, seconds]) => sum + seconds, 0)
  const samples = new Float32Array(Math.round(total * rate))
  let at = 0
  for (const [voiced, seconds] of parts) {
    const end = at + Math.round(seconds * rate)
    if (voiced) {
      for (let i = at; i < end; i += 1) samples[i] = 0.3 * Math.sin((i / rate) * 2 * Math.PI * 180)
    }
    at = end
  }
  return samples
}

test('the mouth keeps to the voice: it starts with it, pauses in its pauses and stops with it', () => {
  const samples = utterance([[false, 0.3], [true, 0.8], [false, 0.4], [true, 0.6], [false, 0.2]])
  const voicing = audioVoicing(samples, 16_000)!
  assert.ok(Math.abs(voicing.voiceStart - 0.3) < 0.02 && Math.abs(voicing.voiceEnd - 2.1) < 0.02)
  assert.equal(voicing.pauses.length, 1)
  const cues = [
    { viseme: 'open' as const, duration: 0.5, emphasis: false },
    { viseme: 'wide' as const, duration: 0.5, emphasis: false },
    { viseme: 'rest' as const, duration: 0.2, emphasis: false },
    { viseme: 'round' as const, duration: 0.8, emphasis: false },
  ]
  const spans = alignVisemeTimelineToAudio(cues, 2.3, voicing)
  assert.equal(spans[0]!.viseme, 'rest', 'still before the voice')
  assert.ok(Math.abs(spans[0]!.endsAt - 0.3) < 0.02)
  const pause = spans.find((span, i) => span.viseme === 'rest' && i > 0)!
  const before = spans[spans.indexOf(pause) - 1]!
  assert.ok(Math.abs(before.endsAt - 1.1) < 0.03, `pause starts with the audio's: ${before.endsAt}`)
  assert.ok(Math.abs(pause.endsAt - 1.5) < 0.03, `and ends with it: ${pause.endsAt}`)
  assert.ok(Math.abs(spans.at(-1)!.endsAt - 2.1) < 0.02, 'stops with the voice')
  // Spread evenly, the mouth was already open through the silence before the voice.
  const even = alignVisemeTimeline(cues, 2.3)
  assert.equal(visemeAt(even, 0.1)?.viseme, 'open')
  assert.equal(visemeAt(spans, 0.1)?.viseme, 'rest')
})

test('a small tsu shuts the mouth in the silence the voice makes for it, not over the vowel before', async () => {
  const cues = await compileTextVisemes('ちょっとまって', 'ja-JP')
  // Said unevenly: its first silence comes later than an even spread would put it.
  const voicing = { voiceStart: 0, voiceEnd: 1.6, pauses: [[0.45, 0.62], [1.15, 1.32]] as const }
  const spans = alignVisemeTimelineToAudio(cues, 1.6, voicing)
  for (const [from, to] of voicing.pauses) {
    assert.equal(visemeAt(spans, (from + to) / 2)?.viseme, 'closed')
    assert.notEqual(visemeAt(spans, from - 0.02)?.viseme, 'closed')
    assert.notEqual(visemeAt(spans, to + 0.02)?.viseme, 'closed')
  }
  // Without a silence of its own it is spread with the rest, as before.
  const none = alignVisemeTimelineToAudio(cues, 1.6, { ...voicing, pauses: [] })
  assert.deepEqual(none.map((span) => span.viseme), spans.map((span) => span.viseme))
})

test('a comma has its silence before a small tsu does, and only a small tsu between two sounds has one', async () => {
  const lay = async (text: string, locale: string, voiceEnd: number, pauses: [number, number][]) => {
    const spans = alignVisemeTimelineToAudio(await compileTextVisemes(text, locale), voiceEnd, { voiceStart: 0, voiceEnd, pauses })
    return (seconds: number) => visemeAt(spans, seconds)?.viseme
  }
  // One silence for both: it is the comma's.
  assert.equal((await lay('ちょっと、まって', 'ja-JP', 1.6, [[0.4, 0.6]]))(0.5), 'rest')
  // At the start or the end, or against a comma, it takes none from inside.
  assert.notEqual((await lay('っていうか', 'ja-JP', 1.2, [[0.3, 0.45]]))(0.28), 'closed')
  assert.notEqual((await lay('っっていうか', 'ja-JP', 1.6, [[0.6, 0.75]]))(0.58), 'closed')
  assert.notEqual((await lay('うん、って言った', 'ja-JP', 1.8, [[0.4, 0.6], [0.95, 1.1]]))(0.9), 'closed')
  assert.notEqual((await lay('ばかなのっ', 'ja-JP', 1, [[0.6, 0.73]]))(0.78), 'closed')
  assert.notEqual((await lay('うるさいっ、もう', 'ja-JP', 1.8, [[0.6, 0.72], [1, 1.3]]))(0.75), 'rest')
  // Two are one silence.
  assert.notEqual((await lay('えっっそう', 'ja-JP', 1.4, [[0.3, 0.45], [0.8, 0.95]]))(0.6), 'closed')
  // The lips of an mm or a pp are not silences.
  assert.notEqual((await lay('Hmmm I do not know.', 'en-US', 2.4, [[0.8, 1.1]]))(0.95), 'closed')
  assert.notEqual((await lay('I am so happy to see you.', 'en-US', 2.4, [[1.35, 1.5]]))(1.42), 'closed')
})

test('the full stop a text ends on takes no pause within it, so the last sound is still given its mouth', () => {
  const cues = [
    { viseme: 'open' as const, duration: 0.8, emphasis: false },
    { viseme: 'wide' as const, duration: 0.1, emphasis: false },
    { viseme: 'rest' as const, duration: 0.34, emphasis: false },
  ]
  const spans = alignVisemeTimelineToAudio(cues, 1.2, { voiceStart: 0, voiceEnd: 1, pauses: [[0.7, 0.9]] })
  assert.equal(visemeAt(spans, 0.97)?.viseme, 'wide')
  assert.ok(Math.abs(spans.at(-1)!.endsAt - 1) < 1e-9)
})

test('without voicing the shapes are spread over the whole audio as before', () => {
  const cues = [{ viseme: 'open' as const, duration: 1, emphasis: false }]
  assert.deepEqual(alignVisemeTimelineToAudio(cues, 2, null), alignVisemeTimeline(cues, 2))
})

test('a place in the text is said where the voice says it: commas in the audio pauses', () => {
  const voicing = { voiceStart: 0.3, voiceEnd: 2.1, pauses: [[1.1, 1.5]] as const }
  const place = textTimeOnAudio('你好呀，今天天气很好', voicing)!
  assert.ok(Math.abs(place(0) - 0.3) < 1e-9, 'the first word with the voice')
  assert.ok(Math.abs(place(3) - 1.1) < 1e-9, 'the comma where the audio pauses')
  assert.ok(Math.abs(place(4) - 1.5) < 1e-9, 'and the next word as it resumes')
  assert.ok(Math.abs(place(7) - 1.8) < 1e-9, 'between, by share of the characters')
  assert.ok(Math.abs(place(10) - 2.1) < 1e-9, 'the last with the voice')
  assert.equal(textTimeOnAudio('你好', null), null)
  const ended = textTimeOnAudio('你好呀，今天天气很好。', voicing)!
  assert.ok(Math.abs(ended(10) - 2.1) < 1e-9 && Math.abs(ended(7) - 1.8) < 1e-9, 'a full stop at the end takes no time')
})

test('the text shapes the mouth, with the vowel\'s own opening; silence closes it', () => {
  const spans = [
    { viseme: 'open' as const, endsAt: 0.2, emphasis: false },
    { viseme: 'round' as const, endsAt: 0.4, emphasis: false, openness: 0.7 },
  ]
  const rounding = articulationOnAudio(spans, 0.3, 0.5)
  assert.equal(rounding.viseme, 'round')
  assert.equal(rounding.openness, 0.7)
  const opening = articulationOnAudio(spans, 0.1, 0.5)
  assert.equal(opening.viseme, 'open')
  assert.equal(opening.openness, undefined)
  assert.deepEqual(articulationOnAudio(spans, 0.3, 0.01), { energy: 0.01, viseme: 'rest', amount: 0 })
})

test('without a text, loudness opens and closes the mouth but gives it no shape', () => {
  for (const energy of [0.1, 0.2, 0.35, 0.6, 0.9]) {
    assert.equal(articulationOnAudio([], 0.1, energy).viseme, 'open')
    assert.equal(articulationOnAudio([], 0.1, energy).amount, energy)
  }
  assert.equal(articulationOnAudio([], 0.1, 0.02).viseme, 'rest')
})

test('past the last span the last shape holds; before the first, or on audio that is not a number, it stays sound', () => {
  const spans = [{ viseme: 'round' as const, endsAt: 0.2, emphasis: false }]
  assert.equal(articulationOnAudio(spans, 0.5, 0.4).viseme, 'round')
  assert.equal(articulationOnAudio(spans, -0.05, 0.4).viseme, 'open')
  for (const loudness of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    assert.deepEqual(articulationOnAudio(spans, 0.1, loudness), { energy: 0, viseme: 'rest', amount: 0 })
    assert.deepEqual(articulationOnAudio([], 0.1, loudness), { energy: 0, viseme: 'rest', amount: 0 })
  }
  assert.equal(articulationOnAudio([], 0.1, 3).amount, 1)
})

test('a vowel\'s opening carries from the text into the spans', async () => {
  const cues = [
    { viseme: 'round' as const, duration: 0.1, emphasis: false, openness: 0.6 },
    { viseme: 'open' as const, duration: 0.1, emphasis: false },
  ]
  const spans = alignVisemeTimeline(cues, 1)
  assert.equal(spans[0]!.openness, 0.6)
  assert.equal('openness' in spans[1]!, false)
})
