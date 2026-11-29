import type { GlanceChoice, GlanceManner, GlancePicker } from '../figureDirection'
import assert from 'node:assert/strict'
import test from 'node:test'
import { AmbientMotionController } from './ambientMotion'

const EYES_ONLY: GlanceManner = { turnShare: 0, pace: 1, rollAndTorso: false, rollScale: 0, rollWalk: 0, rollReach: 0, rollPace: 1, waitForRoll: false, waitForTorso: false }
const BROAD: GlanceManner = { turnShare: 1, pace: 1, rollAndTorso: true, rollScale: 1, rollWalk: 0, rollReach: 1, rollPace: 1.35, waitForRoll: true, waitForTorso: true }

function picker(choice: Omit<GlanceChoice, 'manner'>, manner: GlanceManner, hold = 1) {
  const calls = { late: 0, looks: 0 }
  const glances: GlancePicker = {
    firstDelaySeconds: () => 0.5,
    resumeDelaySeconds: () => 0.3,
    turnDelaySeconds: () => 0.1,
    lateDelaySeconds: () => { calls.late += 1; return 0.7 },
    choose: () => { calls.looks += 1; return { ...choice, manner } },
    holdSeconds: () => hold,
  }
  return { glances, calls }
}

test('a look goes where the picker says, after its first wait', () => {
  const { glances, calls } = picker({ gazeX: 0.6, gazeY: 0.2 }, BROAD, 10)
  const motion = new AmbientMotionController({ createGlancePicker: () => glances }, () => 0.5)
  assert.equal(motion.sample(0, true).eyeX, 0)
  assert.equal(motion.sample(0.45, true).eyeX, 0)
  let pose = motion.sample(0.45, true)
  for (let t = 0.5; t <= 3; t += 1 / 60) pose = motion.sample(t, true)
  assert.equal(calls.looks, 1)
  assert.ok(pose.angleX > 0.1, 'the head turns toward it')
  assert.ok(Math.abs(pose.body) > 0, 'and the torso follows a broad look')
})

test('a look in an eyes-only manner leaves the head and the torso where they are', () => {
  const { glances } = picker({ gazeX: 0.6, gazeY: 0 }, EYES_ONLY)
  const motion = new AmbientMotionController({ createGlancePicker: () => glances }, () => 0.5)
  let pose = motion.sample(0, true)
  for (let t = 0; t <= 2; t += 1 / 60) pose = motion.sample(t, true)
  assert.ok(Math.abs(pose.angleX) < 1e-9 && Math.abs(pose.angleZ) < 1e-9 && Math.abs(pose.body) < 1e-9)
  assert.ok(pose.eyeX > 0.3)
})

test('frames that come too late for the looks scheduled catch up eight at most, then wait the picker\'s late wait', () => {
  const { glances, calls } = picker({ gazeX: 0.2, gazeY: 0 }, EYES_ONLY, 0.05)
  const motion = new AmbientMotionController({ createGlancePicker: () => glances }, () => 0.5)
  motion.sample(0, true)
  motion.sample(100, true)
  assert.equal(calls.looks, 8)
  assert.equal(calls.late, 1)
})

test('turned off, every axis comes back to rest', () => {
  const { glances } = picker({ gazeX: 0.6, gazeY: 0.2 }, BROAD)
  const motion = new AmbientMotionController({ createGlancePicker: () => glances }, () => 0.5)
  for (let t = 0; t <= 3; t += 1 / 60) motion.sample(t, true)
  let pose = motion.sample(3, false)
  for (let t = 3; t <= 5; t += 1 / 60) pose = motion.sample(t, false)
  for (const value of Object.values(pose)) assert.ok(Math.abs(value) < 1e-6)
})
