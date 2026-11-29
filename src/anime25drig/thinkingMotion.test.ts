import type { ThinkingPicker } from '../figureDirection'
import type { ThinkingMotionPose } from './thinkingMotion'
import assert from 'node:assert/strict'
import test from 'node:test'
import { ThinkingMotionController } from './thinkingMotion'

const POSE: ThinkingMotionPose = { angleX: -0.05, angleY: 0.03, angleZ: -0.05, eyeX: -0.2, eyeY: 0.02, brow: 0.04, mouthCY: 0.01, mouthCAng: 0, mouthScale: -0.05 }

function steady(hold = Number.POSITIVE_INFINITY): { picker: ThinkingPicker, shifts: () => number } {
  let shifts = 0
  return {
    picker: { start: () => 0.2, shift: () => { shifts += 1; return { checkIn: false, pose: POSE } }, holdSeconds: () => hold },
    shifts: () => shifts,
  }
}

test('thinking eases into the pose the picker gives, eyes before the head, and holds it', () => {
  const { picker, shifts } = steady()
  const motion = new ThinkingMotionController({ createThinkingPicker: () => picker }, () => 0.5)
  for (let t = 0; t < 0.45; t += 1 / 60) motion.sample(t, true)
  const early = { ...motion.sample(0.45, true) }
  assert.ok(early.eyeX / POSE.eyeX > early.angleX / POSE.angleX, 'the eyes are further along than the head')
  let pose = motion.sample(0.45, true)
  for (let t = 0.5; t <= 4; t += 1 / 60) pose = motion.sample(t, true)
  for (const key of Object.keys(POSE) as (keyof ThinkingMotionPose)[]) assert.ok(Math.abs(pose[key] - POSE[key]) < 1e-6, key)
  assert.equal(shifts(), 1)
})

test('a shift comes again after the picker\'s hold, and stopping lets the pose go', () => {
  const { picker, shifts } = steady(1)
  const motion = new ThinkingMotionController({ createThinkingPicker: () => picker }, () => 0.5)
  for (let t = 0; t <= 6; t += 1 / 60) motion.sample(t, true)
  assert.ok(shifts() >= 2)
  let pose = motion.sample(6, false)
  for (let t = 6; t <= 8; t += 1 / 60) pose = motion.sample(t, false)
  for (const value of Object.values(pose)) assert.ok(Math.abs(value) < 1e-6)
})
