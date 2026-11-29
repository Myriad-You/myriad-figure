import type { RandomActionFrame } from './randomAction'
import assert from 'node:assert/strict'
import test from 'node:test'
import { RotatingIdlePicker } from '../defaultDirection/idle'
import {
  applyRandomActionFrame,
  HANDOFF_MAX,
  HANDOFF_MIN,
  idleHandoffSeconds,
  RandomActionController,
} from './randomAction'

test('composes expressions and gestures without reopening authored closed eyes', () => {
  const target = {
    angleX: 0.95,
    angleY: 0,
    angleZ: 0,
    body: 0,
    eyeX: 0,
    eyeY: 0,
    brow: 0.1,
    browAngSym: 0,
    eyeOpenL: 0,
    eyeOpenR: 0.8,
    irisScale: 1,
    armY: 0,
    armPos: 0,
  }
  const frame: RandomActionFrame = {
    angleX: 0.2,
    angleY: 0.1,
    angleZ: 0,
    body: 0.1,
    eyeX: 0.1,
    eyeY: 0,
    brow: 0.2,
    browAngSym: 0.1,
    eyeOpen: 0.1,
    irisScale: -0.05,
    armY: 0.3,
    armPos: -0.1,
    ambientScale: 0.4,
  }
  applyRandomActionFrame(target, frame, 1)

  assert.ok(target.angleX > 0.95 && target.angleX < 1)
  assert.equal(target.eyeOpenL, 0)
  assert.equal(target.eyeOpenR, 0.9)
  assert.ok(Math.abs(target.brow - 0.3) < 1e-12)
  assert.equal(target.armY, 0.3)
  assert.equal(target.armPos, -0.1)
})

test('the handoff window is set by the residue, not by whoever arrives', () => {
  const residue = (overrides: Partial<RandomActionFrame>): RandomActionFrame => ({
    angleX: 0,
    angleY: 0,
    angleZ: 0,
    body: 0,
    eyeX: 0,
    eyeY: 0,
    brow: 0,
    browAngSym: 0,
    eyeOpen: 0,
    irisScale: 0,
    armY: 0,
    armPos: 0,
    ambientScale: 1,
    ...overrides,
  })
  // 窗口跟出段残留走：抬肩的大残留要比 softBlink 的残渣更长。
  const heavy = idleHandoffSeconds(residue({ armY: 0.42 }))
  const faint = idleHandoffSeconds(residue({ angleZ: 0.04 }))
  assert.ok(heavy > faint)
  assert.equal(idleHandoffSeconds(residue({})), HANDOFF_MIN)
  for (const window of [heavy, faint]) {
    assert.ok(window >= HANDOFF_MIN && window <= HANDOFF_MAX)
  }
  // Saturates rather than growing without bound on an out-of-range residue.
  assert.equal(idleHandoffSeconds(residue({ body: 9 })), HANDOFF_MAX)
})

test('idle life starts after the picker\'s first wait, plays each clip it picks for its length, and rests', () => {
  const controller = new RandomActionController(new RotatingIdlePicker())
  const moving = (t: number) => {
    const frame = controller.sample(t, true, false)
    return Math.max(Math.abs(frame.angleX), Math.abs(frame.angleY), Math.abs(frame.angleZ), Math.abs(frame.body))
  }
  assert.equal(moving(0), 0)
  assert.equal(moving(1.9), 0, 'nothing before the first wait (2 s)')
  let peak = 0
  for (let t = 2; t <= 4.8; t += 1 / 60) peak = Math.max(peak, moving(t))
  assert.ok(peak > 0.01, 'the first clip moves her')
  let late = 0
  for (let t = 5.6; t <= 8.6; t += 1 / 60) late = Math.max(late, moving(t))
  assert.ok(late < peak / 4, 'and she rests after it')
})

test('a clip held off by directed motion does not play over it', () => {
  const controller = new RandomActionController(new RotatingIdlePicker())
  let peak = 0
  for (let t = 0; t <= 6; t += 1 / 60) {
    const frame = controller.sample(t, true, true)
    peak = Math.max(peak, Math.abs(frame.angleX), Math.abs(frame.body))
  }
  assert.ok(peak < 0.01)
})
