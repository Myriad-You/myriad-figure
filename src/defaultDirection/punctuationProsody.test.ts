import assert from 'node:assert/strict'
import test from 'node:test'
import { alignTextProsody } from './punctuationProsody'

const input = (text: string) => ({ utteranceId: 'u', text, startedAtMs: 0 })

test('one accent per clause, at its middle, at its share of the audio', () => {
  const text = 'Hello there, how are you? Fine.'
  const aligned = alignTextProsody(input(text), { durationMs: 3_100, accents: [{ offsetMs: 50, intensity: 1 }] })
  assert.equal(aligned.durationMs, 3_100)
  assert.equal(aligned.accents.length, 3)
  assert.deepEqual(aligned.accents.map(accent => accent.textOffset), [5, 18, 27])
  assert.deepEqual(aligned.accents.map(accent => accent.offsetMs), [500, 1_800, 2_700])
  assert.ok(aligned.accents.every(accent => accent.offsetMs !== 50), "the audio's own accents are not kept")
})

test('with where each character is said, an accent lands where its clause is spoken', () => {
  const text = '你好，今天怎么样？'
  const aligned = alignTextProsody(input(text), { durationMs: 2_000, accents: [] }, offset => 0.1 + offset * 0.2)
  assert.deepEqual(aligned.accents.map(accent => accent.offsetMs), [300, 1_100])
})

test('clauses closer than the accent gap give one accent; empty clauses and empty audio give none', () => {
  assert.equal(alignTextProsody(input('A, b, c, d.'), { durationMs: 600, accents: [] }).accents.length, 2)
  assert.equal(alignTextProsody(input('…!?'), { durationMs: 1_000, accents: [] }).accents.length, 0)
  assert.deepEqual(alignTextProsody(input('Hello.'), { durationMs: 0, accents: [] }), { durationMs: 0, accents: [] })
})
