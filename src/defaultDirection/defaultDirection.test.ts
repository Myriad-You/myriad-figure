import type { TouchObservation } from '../interaction/touchGesture'
import type { SpeechProsodyPlan } from '../speech/prosody'
import assert from 'node:assert/strict'
import test from 'node:test'
import { FigureChannel } from '../channel'
import { dispatchMeropeListening } from '../events/performanceEvents'
import { RigMotionCoordinator } from '../motion/coordinator'
import { AudioAccentDirector } from './coSpeech'
import { PeriodicGlancePicker } from './glance'
import { BEAT_NOD, BeatNodChoreographer } from './groove'
import { RotatingIdlePicker } from './idle'
import { idleSpeechDriverPatch } from './idleSpeech'
import { AS_DIRECTED, DEFAULT_DIRECTION, LYRIC_MUSIC_REACTION } from './index'
import { HoldWhileTyping, TYPING_PAUSE_MS } from './listening'
import { SteadyThinkingPicker } from './thinking'
import { REGION_REACTION, RegionTouchSource, TOUCH_RELEASE_MS } from './touch'

test('idle clips come round in a fixed order, four to seven seconds apart', () => {
  const picker = new RotatingIdlePicker()
  const first = Array.from({ length: 12 }, () => picker.choose())
  assert.deepEqual(first.slice(6).map(choice => choice.action), first.slice(0, 6).map(choice => choice.action))
  assert.equal(new Set(first.slice(0, 6).map(choice => choice.action)).size, 6)
  for (const choice of first) {
    assert.ok(choice.restSeconds >= 4 && choice.restSeconds <= 7)
    assert.equal(choice.mood, null)
    assert.equal(choice.intensity, 1)
  }
  assert.deepEqual(first.slice(0, 2).map(choice => choice.direction), [1, -1])
})

test('glances go aside and back, alternating sides, held shorter while she talks', () => {
  const picker = new PeriodicGlancePicker()
  const moment = { turn: null, speaking: false, gazeX: 0, gazeY: 0 }
  const looks = Array.from({ length: 4 }, () => picker.choose())
  assert.ok(looks[0]!.gazeX > 0 && looks[2]!.gazeX < 0)
  assert.equal(looks[1]!.gazeX, 0)
  assert.equal(looks[3]!.gazeX, 0)
  assert.ok(looks.every(look => !look.manner.rollAndTorso), 'eyes and head only')
  assert.ok(picker.holdSeconds({ ...moment, speaking: true }) < picker.holdSeconds(moment))
})

test('a thought takes one pose and keeps it', () => {
  const picker = new SteadyThinkingPicker()
  assert.ok(picker.start() < 1)
  const shift = picker.shift()
  assert.equal(shift.checkIn, false)
  assert.equal(picker.holdSeconds(), Number.POSITIVE_INFINITY)
})

test('one nod on each locked beat, none while the beat is not locked', () => {
  const groove = new BeatNodChoreographer()
  const at = (position: number, confidence = 0.9) => groove.nod({ nowSeconds: position / 2, bpm: 120, position, confidence, onset: false, pulse: 0 })
  const nods = [0.1, 0.5, 0.9, 1.1, 1.6, 2.05, 2.5, 3.2].map(position => at(position))
  assert.deepEqual(nods.map(nod => nod !== null), [false, false, false, true, false, true, false, true])
  assert.equal(nods[3], BEAT_NOD)
  assert.equal(at(4.1, 0.2), null)
  assert.equal(at(5.1), null, 'the beat it locks on again mid-way is not nodded to')
  assert.ok(at(6.1))
  assert.equal(groove.motif(), null)
})

test('speech keeps the accents of the prosody a spoken line brings, predicts none from text and plays no gesture', () => {
  const director = new AudioAccentDirector()
  const predicted = director.predict({ utteranceId: 'u', text: 'Really? Yes, really.', startedAtMs: 100, streaming: false })
  assert.deepEqual(predicted.accents, [])
  assert.ok(predicted.durationMs > 0)
  const audio: SpeechProsodyPlan = { utteranceId: 'u', startedAtMs: 100, durationMs: 1200, accents: [{ offsetMs: 300, intensity: 0.8 }] }
  director.direct('m', [{ text: 'Really', intent: 'tease' }], null, [])
  assert.deepEqual(director.refine(audio, 'Really? Yes, really.', 'm', null, [], 200), { prosody: audio, phrases: 0 })
  assert.deepEqual(director.behaviorPlan(audio, { start: 0, end: 1 }).behaviors, [])
})

function contact(id: number, region: TouchObservation['region'], phase: TouchObservation['phase'], gesture: TouchObservation['gesture'] = 'hold'): TouchObservation {
  return { id, phase, gesture, region, durationMs: 0, distance: 0, speed: 0, repeatCount: 0, x: 0, y: 0, position: { x: 0.2, y: -0.1 } }
}

test('each region has its one reaction; an appraisal for the contact replaces it; nothing carries into speech', () => {
  const coordinator = new RigMotionCoordinator()
  let changes = 0
  const touch = new RegionTouchSource(coordinator, () => { changes += 1 })
  touch.update('page', contact(1, 'body', 'start'), 0)
  assert.equal(touch.current()?.behaviors[0]?.form.id, REGION_REACTION.body)
  assert.equal(coordinator.snapshot(0).owners.headBody, 'performance')
  const revision = touch.version()
  touch.refine('page', revision - 1, 'withdraw', 10)
  assert.equal(touch.current()?.behaviors[0]?.form.id, REGION_REACTION.body, 'an appraisal of an older meaning is not used')
  touch.refine('page', revision, 'withdraw', 10)
  assert.equal(touch.current()?.behaviors[0]?.form.id, 'withdraw')
  touch.update('page', contact(1, 'face', 'update'), 20)
  assert.ok(touch.version() > revision)
  assert.equal(touch.current()?.behaviors[0]?.form.id, REGION_REACTION.face)
  const id = touch.current()!.behaviors[0]!.id
  touch.notePresented('page', { behaviorId: id, reaction: 'notice', atMs: 30 }, 30)
  assert.equal(touch.displayedReaction('page', 1), 'notice')
  assert.equal(touch.displayedReaction('page', 2), null)
  touch.expectSpeech('page', 'notice', 40)
  touch.accompanySpeech('line', 50)
  assert.equal(touch.speechContinuation(60, () => true), null)
  assert.ok(changes > 0)
})

test('a reaction stays while the finger does and goes a moment after it leaves', async () => {
  const coordinator = new RigMotionCoordinator()
  const touch = new RegionTouchSource(coordinator, () => {})
  touch.update('page', contact(3, 'hair', 'start', 'stroke'), 0)
  touch.update('page', contact(3, 'hair', 'end', 'stroke'), 500)
  const ending = touch.current()!.behaviors[0]!
  assert.ok(ending.timing.end, 'the plan says when it ends')
  await new Promise(resolve => setTimeout(resolve, TOUCH_RELEASE_MS + 50))
  assert.equal(touch.current(), null)
  assert.equal(coordinator.snapshot(2000).owners.headBody, 'idle')
})

test('cues play as directed; music settles, sings during a lyric and otherwise listens', () => {
  const directive = { phase: 'delivery', moodRevision: 1, motionStyle: 'even', plan: { cues: [{ intent: 'greet', atMs: 0, intensity: 1, tempo: 1, fadeInMs: 100, fadeOutMs: 100, interrupt: 'queue' }] } } as const
  const selection = AS_DIRECTED.select(directive, [], 0)
  assert.equal(selection.directive, directive)
  assert.deepEqual(selection.decisions.map(decision => decision.intent), ['greet'])
  const signal = { sampleTimeSeconds: 0, audio: null, beatFrame: {}, phrase: null } as never
  const phrase = { sampleTimeSeconds: 0, audio: null, beatFrame: {}, phrase: { start: 0, end: 1, confidence: 1 } } as never
  assert.equal(LYRIC_MUSIC_REACTION.sample(phrase, 0, true, true), 'settle')
  assert.equal(LYRIC_MUSIC_REACTION.sample(phrase, 0, false, true), 'sing')
  assert.equal(LYRIC_MUSIC_REACTION.sample(signal, 0, false, true), 'listen')
  assert.equal(LYRIC_MUSIC_REACTION.sample(phrase, 0, false, false), 'listen')
  assert.deepEqual(DEFAULT_DIRECTION.standing.bearing(5, 20), DEFAULT_DIRECTION.standing.bearing(90, 85), 'one way of standing for every mood')
  assert.equal(DEFAULT_DIRECTION.standing.bearing(70, 48).posture, 'neutral')
})

test('the resting mouth is still and smiles a little above a middling mood; nothing while she speaks', () => {
  assert.deepEqual(idleSpeechDriverPatch(80, true), {})
  assert.equal(idleSpeechDriverPatch(80, false).lipCurve, 0.1)
  assert.equal(idleSpeechDriverPatch(40, false).lipCurve, 0)
  assert.equal(idleSpeechDriverPatch(80, false).jaw, 0)
})

test('one hold while they type: it starts with the first character and ends after a pause in typing', () => {
  const channel = new FigureChannel()
  let now = 1000
  let changes = 0
  const listening = new HoldWhileTyping(() => { changes += 1 }, () => now, channel)
  listening.start()
  assert.equal(listening.current(now), null)
  dispatchMeropeListening(channel)
  const first = listening.current(now)
  assert.equal(first?.behaviors[0]?.form.id, 'listen')
  for (let i = 0; i < 4; i += 1) {
    now += 1000
    dispatchMeropeListening(channel)
    assert.equal(listening.current(now), first, 'each character keeps the same hold')
  }
  assert.equal(listening.current(now + TYPING_PAUSE_MS - 1), first)
  assert.equal(listening.current(now + TYPING_PAUSE_MS), null, 'a pause ends it')
  now += TYPING_PAUSE_MS
  dispatchMeropeListening(channel)
  assert.notEqual(listening.current(now), first, 'typing after the pause starts another')
  assert.equal(changes, 2)
  listening.stop()
  assert.equal(listening.current(now), null)
})
