import assert from 'node:assert/strict'
import test from 'node:test'
import { compileSingingTimeline, stretchCues } from './singingTimeline'

test('stretches compiled visemes across a lyric token', () => {
  const cues = stretchCues(
    [
      { viseme: 'closed', duration: 0.05, emphasis: false },
      { viseme: 'open', duration: 0.1, emphasis: true },
    ],
    1,
    0.3,
  )
  assert.equal(cues.length, 2)
  assert.equal(cues[0].start, 1)
  assert.equal(cues[0].end, 1.1)
  assert.equal(cues[0].viseme, 'closed')
  assert.equal(cues[1].start, 1.1)
  assert.equal(cues[1].end, 1.3)
  assert.equal(cues[1].viseme, 'open')
  assert.equal(cues[1].emphasis, true)
})

test('compiles verbatim tokens onto their absolute clock', async () => {
  const cues = await compileSingingTimeline({
    verbatim: [
      {
        time: 0.5,
        duration: 0.8,
        text: 'ba',
        words: [
          { time: 0.5, duration: 0.4, text: 'ba' },
          { time: 1.2, duration: 0.3, text: '  ' },
        ],
      },
    ],
  })
  assert.ok(cues.length > 0)
  assert.equal(cues[0].start, 0.5)
  assert.ok(cues.at(-1)!.end <= 0.9 + 1e-9)
  assert.ok(
    cues.some((cue) => cue.viseme === 'closed' || cue.viseme === 'open'),
  )
})

test('fills line lyrics until the next line then rests', async () => {
  const cues = await compileSingingTimeline({
    lines: [
      { time: 1, text: 'ba' },
      { time: 3, text: 'ee' },
    ],
  })
  assert.ok(cues.length > 0)
  assert.equal(cues[0].start, 1)
  const firstLineEnd = Math.max(
    ...cues.filter((cue) => cue.start < 3).map((cue) => cue.end),
  )
  assert.ok(firstLineEnd <= 3 + 1e-9)
  assert.ok(cues.some((cue) => cue.start >= 3))
})

test('leaves an empty timeline when there are no lyrics', async () => {
  assert.deepEqual(await compileSingingTimeline({}), [])
  assert.deepEqual(
    await compileSingingTimeline({ lines: [], verbatim: [] }),
    [],
  )
})

async function sung(text: string, duration: number, locale?: string) {
  return compileSingingTimeline({
    verbatim: [{ time: 0, duration, text, words: [{ time: 0, duration, text }] }],
    locale,
  })
}
const seconds = (cue: { start: number, end: number }) => cue.end - cue.start

test('a held note is held in its vowel, not with the lips shut', async () => {
  for (const [text, locale] of [['ま', 'ja'], ['吗', 'zh'], ['ma', 'en']]) {
    const [lips, vowel, ...rest] = await sung(text, 2, locale)
    assert.equal(lips.viseme, 'closed')
    assert.ok(seconds(lips) >= 0.09 && seconds(lips) <= 0.11, `${text} ${seconds(lips)}`)
    assert.equal(vowel.viseme, 'open')
    assert.ok(seconds(vowel) > 1.4)
    assert.ok(Math.abs((rest.at(-1) ?? vowel).end - 2) < 1e-9)
  }
})

test('a quick note keeps the consonant its share', async () => {
  const [lips, vowel] = await sung('ま', 0.1, 'ja')
  assert.ok(Math.abs(seconds(lips) / seconds(vowel) - 0.04 / 0.135) < 1e-6)
})

test('a consonant is not drawn out behind another cue of its shape, nor cut short of its own length', async () => {
  // 3 s over さ ん ぽ: the ん has its beat with the lips shut, the p no more than its 0.1 s.
  const lips = (await sung('さんぽ', 3, 'ja')).find((cue) => cue.viseme === 'closed')!
  assert.ok(seconds(lips) < 1.1, `${seconds(lips)}`)
  const stop = (await sung('いった', 3, 'ja')).find((cue) => cue.viseme === 'closed')!
  assert.ok(seconds(stop) > 0.15 && seconds(stop) < 0.2, `${seconds(stop)}`)
  // 是 is one shape from its consonant on: it holds its whole beat.
  assert.ok(seconds((await sung('是我', 2, 'zh'))[0]) > 0.8)
})

test('a note that is all consonant is held in it', async () => {
  for (const text of ['ん', 'っ']) {
    const cues = await sung(text, 1, 'ja')
    assert.equal(cues.length, 1)
    assert.ok(Math.abs(seconds(cues[0]) - 1) < 1e-9)
  }
})

test('a sung u stays smaller than an o, also right after it', async () => {
  const [o, u, ...rest] = await sung('おう', 1, 'ja')
  assert.equal(rest.length, 0)
  assert.equal(o.openness ?? 1, 1)
  assert.ok(u.openness! < 1)
})
