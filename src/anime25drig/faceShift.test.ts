import type { Anime25DDriver } from '@myriad-you/figure-player'
import type { BodyControl } from '@myriad-you/figure-player/contract'
import assert from 'node:assert/strict'
import test from 'node:test'
import { IDENTITY_DRIVER } from '@myriad-you/figure-player'
import { BODY_CONTROLS, FACE_PRESETS, tierExtent } from '@myriad-you/figure-player/contract'
import { DirectedPoseController } from './directedPose'

const FPS = 60

function controller(): DirectedPoseController {
  const value = new DirectedPoseController()
  value.setCapabilities([...new Set(Object.values(BODY_CONTROLS).map((control) => control.capability))])
  return value
}

function look(face: string) {
  const targets = Object.fromEntries(
    Object.entries(FACE_PRESETS[face].targets).map(([control, tier]) => [control, tierExtent(control as BodyControl, tier)!]),
  )
  return { targets, transitionMs: 350, holdMs: 0 }
}

/** Plays from `from` to `to` seconds, the base driver still each frame; the composed drivers per frame. */
function play(pose: DirectedPoseController, from: number, to: number): Anime25DDriver[] {
  const frames: Anime25DDriver[] = []
  for (let i = 1; i <= Math.round((to - from) * FPS); i += 1) {
    const target = { ...IDENTITY_DRIVER }
    pose.apply(1 / FPS, from + i / FPS, target, false)
    frames.push(target)
  }
  return frames
}

test('a change of face carries on from where she is: nothing jumps, and the last look\'s life does not play on', () => {
  const random = Math.random
  Math.random = () => 0.5
  try {
    const pose = controller()
    pose.set(look('sleepy'), 0, 'sleepy', null)
    const before = play(pose, 0, 2.6)
    // Nodding off, part way down.
    assert.ok(before.at(-1)!.headPitch < -0.5)
    pose.set(look('excited'), 2.6, 'excited', 'ease')
    const after = play(pose, 2.6, 4.6)
    const step = (frames: Anime25DDriver[], index: number, key: keyof Anime25DDriver) =>
      Math.abs((frames[index][key] as number) - (index ? (frames[index - 1][key] as number) : (before.at(-1)![key] as number)))
    for (const key of ['headPitch', 'lidL', 'eyeWide'] as const) {
      assert.ok(step(after, 0, key) < 0.05, `${key} jumped at the change: ${step(after, 0, key)}`)
    }
    // The head comes up from the nod within a second (before the new look's own nod at 0.9 s),
    // not after the old nod would have run its course.
    const settled = after[Math.round(FPS * 0.8)]
    assert.ok(settled.headPitch > -0.1, `${settled.headPitch}`)
    assert.ok(settled.lidL > 0.9, `${settled.lidL}`)
  } finally {
    Math.random = random
  }
})

test('a change of face goes through her in order: the eyes first, the head after; a pause holds her first', () => {
  const started = (shift: string, control: keyof Anime25DDriver) => {
    const pose = controller()
    pose.set({ targets: {}, transitionMs: 350, holdMs: 0 }, 0, null, null)
    play(pose, 0, 0.5)
    pose.set({ targets: { gazeHorizontal: 0.8, headTurn: 0.6 }, transitionMs: 350, holdMs: 0 }, 0.5, null, shift)
    const frames = play(pose, 0.5, 2.5)
    return frames.findIndex((frame) => Math.abs(frame[control] as number) > 0.05) / FPS
  }
  assert.ok(started('ease', 'gazeX') < started('ease', 'headYaw'))
  assert.ok(started('pause', 'gazeX') > started('ease', 'gazeX') + 0.25)
  assert.ok(started('snap', 'headYaw') < started('slow', 'headYaw'))
})

test('a change may pass through looks on the way, bending through them without stopping', () => {
  const random = Math.random
  Math.random = () => 0.5
  try {
    const pose = controller()
    pose.set(look('drowsy'), 0, 'drowsy', null)
    play(pose, 0, 1.5)
    // Dozing to delight, waking up surprised on the way: the mouth falls open and the eyes go wider than delight's.
    pose.set(look('excited'), 1.5, 'excited', 'ease', ['surprised'])
    const frames = play(pose, 1.5, 4)
    const wide = frames.map((frame) => frame.eyeWide)
    const mouth = frames.map((frame) => frame.jaw)
    const peak = Math.max(...wide)
    assert.ok(peak > 0.75, `surprised on the way: ${peak}`)
    assert.ok(Math.max(...mouth) > 0.2 && mouth.at(-1)! < 0.05, `the mouth opened on the way and closed: ${Math.max(...mouth)} ${mouth.at(-1)}`)
    assert.ok(Math.abs(wide.at(-1)! - 0.65) < 0.05, `then excited: ${wide.at(-1)}`)
    // Not held there: it is near its peak only briefly.
    const near = wide.filter((value) => value > peak - 0.03).length / FPS
    assert.ok(near < 0.3, `passed, not held: ${near}s near the peak`)
    // Two looks in turn, and a newer change on the way is the one that holds.
    pose.set(look('content'), 4, 'content', 'ease', ['plain', 'surprised'])
    pose.set(look('shy'), 4.1, 'shy', 'ease')
    const after = play(pose, 4.1, 7.2)
    assert.ok(after.at(-1)!.gazeX > 0.3, 'shy, not content, at the end')
  } finally {
    Math.random = random
  }
})

/** As a host that hands over the bearing it holds on every frame, or `once`; the composed drivers per frame. */
function hold(once: boolean, seconds: number, ...bearing: [ReturnType<typeof look> | null, string | null, string, string[]?]): Anime25DDriver[] {
  const random = Math.random
  Math.random = () => 0.5
  try {
    const pose = controller()
    pose.set(look('drowsy'), 0, 'drowsy', null)
    play(pose, 0, 1.5)
    const [held, face, shift, via] = bearing
    const frames: Anime25DDriver[] = []
    for (let i = 0; i < Math.round(seconds * FPS); i += 1) {
      const at = 1.5 + i / FPS
      if (i === 0 || !once) pose.set(held && structuredClone(held), at, face, shift, via && [...via])
      frames.push(...play(pose, at, at + 1 / FPS))
    }
    return frames
  } finally {
    Math.random = random
  }
}

test('the bearing she holds, handed over on every frame, still takes her through the looks on the way to where it ends', () => {
  const frames = hold(false, 4, look('excited'), 'excited', 'ease', ['surprised'])
  assert.ok(Math.max(...frames.map((frame) => frame.eyeWide)) > 0.75, 'surprised on the way')
  assert.ok(Math.abs(frames.at(-1)!.eyeWide - 0.65) < 0.05, `then excited: ${frames.at(-1)!.eyeWide}`)
  assert.deepEqual(frames, hold(true, 4, look('excited'), 'excited', 'ease', ['surprised']))
})

test('a face given without a pose starts her once, however often it is handed over', () => {
  assert.deepEqual(hold(false, 2, null, 'excited', 'snap'), hold(true, 2, null, 'excited', 'snap'))
})

test('a bearing whose hold ran out is taken up again when handed over, without going the way round again', () => {
  const pose = controller()
  const brief = { ...look('excited'), holdMs: 2000 }
  pose.set(brief, 0, 'excited', 'ease', ['surprised'])
  play(pose, 0, 3)
  // The hold runs out here: the wide eyes fall back to her own, unless the bearing is handed over again.
  const wide = (frames: Anime25DDriver[]) => frames.map((frame) => frame.eyeWide)
  const left = controller()
  left.set(brief, 0, 'excited', 'ease', ['surprised'])
  assert.ok(wide(play(left, 0, 6)).at(-1)! < 0.1)
  const kept: Anime25DDriver[] = []
  for (let at = 3; at < 6; at += 1 / FPS) {
    pose.set(brief, at, 'excited', 'ease', ['surprised'])
    kept.push(...play(pose, at, at + 1 / FPS))
  }
  assert.ok(Math.abs(wide(kept).at(-1)! - 0.65) < 0.05, `${wide(kept).at(-1)}`)
  assert.ok(Math.max(...wide(kept)) < 0.75, `surprised again: ${Math.max(...wide(kept))}`)
})

test('the workbench plays the same look over again each time it is asked to', () => {
  const pose = controller()
  pose.preview('excited', 'ease', 0, ['surprised'])
  play(pose, 0, 3)
  pose.preview('excited', 'ease', 3, ['surprised'])
  assert.ok(Math.max(...play(pose, 3, 5).map((frame) => frame.eyeWide)) > 0.75)
})

test('a move over a look that has her risen already lifts her no further than 1', () => {
  const pose = controller()
  pose.set({ targets: { torsoRise: 1 }, transitionMs: 200, holdMs: 0 }, 0)
  const risen = play(pose, 0, 1.5).at(-1)!
  assert.ok(risen.bodyLift > 0.95, `${risen.bodyLift}`)
  pose.setScore({ id: 1, beats: [{ id: '1:0', atMs: 0, move: { kind: 'startle', amount: 1, count: 1, tempo: 1 } }] }, 1.5, 0)
  const startled = play(pose, 1.5, 2.5)
  assert.ok(startled.some((frame) => frame.eyeWide > 0.5), 'the move played')
  assert.ok(Math.max(...startled.map((frame) => frame.bodyLift)) <= 1)
  // Nor does she sink when her look changes to another as risen under the move.
  pose.setScore({ id: 2, beats: [{ id: '2:0', atMs: 0, move: { kind: 'startle', amount: 1, count: 1, tempo: 1 } }] }, 3, 0)
  const under = play(pose, 3, 3.35)
  pose.set({ targets: { torsoRise: 1, eyeSmile: 0.5 }, transitionMs: 200, holdMs: 0 }, 3.35, 'happy', 'slow')
  const changed = [...under, ...play(pose, 3.35, 5)].map((frame) => frame.bodyLift)
  assert.ok(Math.min(...changed) > 0.95 && Math.max(...changed) <= 1, `${Math.min(...changed)} ${Math.max(...changed)}`)
  // A host that asks for more is left it.
  const asked = { ...IDENTITY_DRIVER, bodyLift: 1.3 }
  controller().write(asked, false)
  assert.equal(asked.bodyLift, 1.3)
})
