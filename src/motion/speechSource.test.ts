import assert from 'node:assert/strict'
import test from 'node:test'
import { SpeechMotionSource } from '../defaultDirection/figure'
import { meropeSpeechEventDetail } from '../speech/speechEvents'
import { RigMotionCoordinator } from './coordinator'

function source(now: () => number) {
  return new SpeechMotionSource(new RigMotionCoordinator(), () => {}, () => [], { now, setTimeout: () => 1, clearTimeout: () => {} })
}

test('streamed text reaches the source as one utterance of its own length, with the accents the direction gives it', () => {
  let now = 1000
  const speech = source(() => now)
  speech.start()
  const event = { source: 'reply' as const, messageId: 'm', utteranceId: 'u' }
  speech.handleForTest({ ...event, phase: 'start' })
  speech.handleForTest({ ...event, phase: 'chunk', text: 'Really? Then let us go.' })
  const prosody = speech.current().prosody!
  assert.equal(prosody.utteranceId, 'u')
  assert.ok(prosody.durationMs > 0)
  assert.deepEqual(prosody.accents, [], 'the default direction predicts no accents from text')
  assert.equal(speech.current().active, true)
  now += 50
  speech.handleForTest({ ...event, phase: 'cancel' })
  assert.equal(speech.current().active, false)
  speech.stop()
})

test('a spoken line\'s prosody reaches the source as given, and its accents are scheduled in windows as they come', () => {
  let now = 1000
  const speech = source(() => now)
  speech.start()
  const event = { source: 'reply' as const, messageId: 'm', utteranceId: 'u' }
  speech.handleForTest({ ...event, phase: 'start' })
  const accents = [{ offsetMs: 300, intensity: 0.7, textOffset: 2 }, { offsetMs: 4000, intensity: 0.7, textOffset: 20 }]
  speech.handleForTest(meropeSpeechEventDetail({ ...event, phase: 'prosody', text: 'Hello there, how are you?', prosody: { utteranceId: 'u', startedAtMs: now, durationMs: 5000, accents } })!)
  assert.deepEqual(speech.current().prosody!.accents, accents)
  assert.deepEqual(speech.current().behaviorPlan?.behaviors ?? [], [], 'no gestures')
  now += 4200
  assert.deepEqual(speech.current().prosody!.accents, accents)
  speech.stop()
})
