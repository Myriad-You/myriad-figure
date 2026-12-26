import assert from 'node:assert/strict'
import test from 'node:test'
import { SpeechHeadTurnController } from './speechHeadTurn'

const REACH = 0.47

/** The controller over one turn of 0.36 held from 0.5 s to 2.5 s, with what else moves her head and eyes. */
function play(moment: (t: number) => { free?: boolean, headYaw?: number, gazeX?: number, lookX?: number }, reach = REACH) {
  const controller = new SpeechHeadTurnController()
  controller.setProsody({
    utteranceId: 'u', startedAtMs: 0, durationMs: 4_000, accents: [],
    headTurns: { reach, turns: [{ id: 't', offsetMs: 500, untilMs: 2_500, yaw: 0.36, turnMs: 700, returnMs: 800 }] },
  } as never, 0, 0)
  return Array.from({ length: 240 }, (_, i) => {
    const t = i / 60
    const at = { free: true, headYaw: 0, gazeX: 0, lookX: 0, ...moment(t) }
    controller.sample(t, at)
    return { t, yaw: controller.yaw, gaze: controller.gaze, head: at.headYaw + controller.yaw, eyes: at.gazeX + controller.gaze }
  })
}

test('a turn goes out, holds still and comes back to exactly nothing, her eyes going the other way', () => {
  const frames = play(() => ({}))
  assert.ok(frames.filter(f => f.t < 0.5 || f.t > 3.4).every(f => f.yaw === 0 && f.gaze === 0))
  const held = frames.filter(f => f.t > 1.3 && f.t < 2.45)
  assert.ok(held.every(f => Math.abs(f.yaw - 0.36) < 1e-9 && f.gaze < 0))
  // One way out and one way back: no shake.
  const steps = frames.slice(1).map((f, i) => f.yaw - frames[i]!.yaw).filter(d => Math.abs(d) > 1e-9)
  assert.equal(steps.slice(1).filter((d, i) => Math.sign(d) !== Math.sign(steps[i]!)).length, 1)
})

test('no turn sets off in a look aside, and one under way stays within the reach and her eyes\' room', () => {
  assert.ok(play(t => ({ gazeX: t > 0.3 ? 0.5 : 0 })).every(f => f.yaw === 0), 'she is looking elsewhere')
  assert.ok(play(t => ({ gazeX: t > 0.4 ? 0.2 : 0, lookX: 0.5 })).every(f => f.yaw === 0), 'or is on her way to')
  const put = play(t => ({ gazeX: t > 0.3 && t < 1 ? 0.5 : 0 }))
  assert.ok(put.filter(f => f.t < 1).every(f => f.yaw === 0) && put.some(f => f.yaw > 0.3), 'put off until the look is over')
  const across = play(t => ({ headYaw: t < 0.9 ? -0.25 : 0 }))
  assert.ok(across.filter(f => f.t < 0.9).every(f => f.yaw === 0) && across.some(f => f.yaw > 0.3), 'put off until her head is back from the other side')
  // A look the same way while she is turned: both together stop at the reach.
  const both = play(t => ({ headYaw: 0.25 * Math.min(1, Math.max(0, t - 1.4) * 4) }))
  assert.ok(both.every(f => f.head <= REACH + 1e-9))
  // Her eyes far the other way for a moment: they stop at their room and her head stays where it is; for longer, the
  // turn is over, once.
  const glance = play(t => ({ gazeX: t > 1.4 && t < 1.8 ? -0.55 : 0 }))
  assert.ok(glance.every(f => f.eyes >= -0.6 - 1e-9))
  assert.ok(glance.filter(f => f.t > 1.3 && f.t < 2.45).every(f => Math.abs(f.yaw - 0.36) < 1e-9))
  const aside = play(t => ({ gazeX: t > 1.4 ? -0.55 : 0 }))
  assert.ok(aside.every(f => f.eyes >= -0.6 - 1e-9))
  assert.ok(aside.filter(f => f.t > 2.9).every(f => f.yaw === 0))
})

test('anything else that takes her head brings her back within 0.4 s, and the turn does not start again', () => {
  const frames = play(t => ({ free: t < 1.5 || t > 1.7 }))
  assert.ok(frames.filter(f => f.t > 1.95).every(f => f.yaw === 0 && f.gaze === 0))
  // On her way back by herself as well (from 2.5 s, over 0.8 s).
  for (const at of [2.52, 2.6, 2.7, 2.85]) {
    const back = play(t => ({ free: t < at }))
    assert.ok(back.filter(f => f.t > at + 0.42).every(f => f.yaw === 0), `taken at ${at}`)
    assert.ok(back.every(f => f.yaw >= 0))
  }
})

test('a turn put off until it could not get there and stay is not begun, and a new line does not swing her across', () => {
  assert.ok(play(t => ({ lookX: t < 1.6 ? 0.5 : 0 })).every(f => f.yaw === 0))
  const controller = new SpeechHeadTurnController()
  const line = (utteranceId: string, yaw: number, offsetMs: number) => controller.setProsody({
    utteranceId, startedAtMs: 0, durationMs: 4_000, accents: [],
    headTurns: { reach: REACH, turns: [{ id: utteranceId, offsetMs, untilMs: offsetMs + 2_500, yaw, turnMs: 700, returnMs: 800 }] },
  } as never, 0, 0)
  line('first', 0.36, 100)
  const yaws: number[] = []
  for (let i = 0; i < 300; i += 1) {
    if (i === 72) line('second', -0.36, 1_250)
    controller.sample(i / 60, { free: true, headYaw: 0, gazeX: 0, lookX: 0 })
    yaws.push(controller.yaw)
  }
  const outward = yaws.findIndex((yaw, i) => i > 72 && yaw < -0.01)
  const back = yaws.findIndex((yaw, i) => i > 72 && yaw < 0.1)
  assert.ok(outward > back && yaws.at(-1) !== undefined && Math.min(...yaws) < -0.3)
  assert.ok(yaws.slice(72, back).every(yaw => yaw >= 0.1 - 1e-9))
})

test('a stress that falls as a turn put off sets out does not hurry it', () => {
  const controller = new SpeechHeadTurnController()
  controller.setProsody({
    utteranceId: 'u', startedAtMs: 0, durationMs: 5_000, accents: [],
    headTurns: { reach: REACH, turns: [{ id: 't', offsetMs: 200, untilMs: 3_000, latestMs: 4_000, yaw: 0.36, turnMs: 700, returnMs: 800, beat: { offsetMs: 1_000, yaw: 0.42 } }] },
  } as never, 0, 0)
  const yaws = Array.from({ length: 180 }, (_, i) => {
    controller.sample(i / 60, { free: true, headYaw: 0, gazeX: 0, lookX: i < 72 ? 0.6 : 0 })
    return controller.yaw
  })
  const out = yaws.findIndex(yaw => yaw > 0.01)
  const there = yaws.findIndex(yaw => yaw > 0.35)
  assert.ok(out >= 72 && there - out > 25, `${there - out} frames to get there`)
})

test('a turn left out part way comes back in one smooth move, wherever it had got to', () => {
  const step = 1 / 60
  const plan = (turns: object[]) => ({ utteranceId: 'u', startedAtMs: 0, durationMs: 6_000, accents: [], headTurns: { reach: REACH, turns } }) as never
  const run = (droppedAt: number) => {
    const controller = new SpeechHeadTurnController()
    controller.setProsody(plan([{ id: 't', offsetMs: 0, untilMs: 2_500, latestMs: 4_000, yaw: 0.45, turnMs: 760, returnMs: 950 }]), 0, 0)
    return Array.from({ length: 300 }, (_, i) => {
      if (i === droppedAt) controller.setProsody(plan([]), i * step, i * step * 1_000)
      controller.sample(i * step, { free: true, headYaw: 0, gazeX: 0, lookX: 0 })
      return controller.yaw
    })
  }
  const hardest = (yaws: number[]) => Math.max(...yaws.slice(2).map((yaw, i) => Math.abs(yaw - 2 * yaws[i + 1]! + yaws[i]!)))
  const whole = hardest(run(-1))
  for (let at = 1; at < 90; at += 1) {
    const yaws = run(at)
    assert.ok(Math.max(...yaws) <= 0.45 + 1e-9 && Math.min(...yaws) >= 0, `at ${at}: no further than it was going, nor past the front`)
    assert.ok(yaws.slice(at + 60).every(yaw => yaw === 0), `at ${at}: back within a second`)
    const ways = yaws.slice(1).map((yaw, i) => yaw - yaws[i]!).filter(d => Math.abs(d) > 1e-9).map(Math.sign)
    assert.ok(ways.slice(1).filter((way, i) => way !== ways[i]).length <= 1, `at ${at}: turns round once`)
    assert.ok(hardest(yaws) <= whole * 1.35, `at ${at}: ${hardest(yaws)} against ${whole}`)
  }
})

test('once there she stays half a second, whatever her eyes do or the line is cut to', () => {
  const stay = (yaws: number[], at: number) => yaws.filter(yaw => Math.abs(yaw - at) < 1e-6).length / 60
  assert.ok(stay(play(t => ({ gazeX: t > 0.55 ? -0.55 : 0 })).map(f => f.yaw), 0.36) >= 0.48)
  const controller = new SpeechHeadTurnController()
  const line = (untilMs: number) => controller.setProsody({
    utteranceId: 'u', startedAtMs: 0, durationMs: 5_000, accents: [],
    headTurns: { reach: REACH, turns: [{ id: 't', offsetMs: 0, untilMs, latestMs: untilMs, yaw: 0.36, turnMs: 700, returnMs: 800 }] },
  } as never, 0, 0)
  line(3_000)
  const yaws = Array.from({ length: 200 }, (_, i) => {
    if (i === 30) line(800)
    controller.sample(i / 60, { free: true, headYaw: 0, gazeX: 0, lookX: 0 })
    return controller.yaw
  })
  assert.ok(stay(yaws, 0.36) >= 0.48)
})

test('a stress moves her on within the reach, smoothly, once she has stayed', () => {
  const run = (yaw: number, beat?: object) => {
    const controller = new SpeechHeadTurnController()
    controller.setProsody({
      utteranceId: 'u', startedAtMs: 0, durationMs: 6_000, accents: [],
      headTurns: { reach: REACH, turns: [{ id: 't', offsetMs: 0, untilMs: 3_000, yaw, turnMs: 800, returnMs: 1_000, beat }] },
    } as never, 0, 0)
    return Array.from({ length: 300 }, (_, i) => {
      controller.sample(i / 60, { free: true, headYaw: 0, gazeX: 0, lookX: 0 })
      return controller.yaw
    })
  }
  const hardest = (yaws: number[]) => Math.max(...yaws.slice(2).map((yaw, i) => Math.abs(yaw - 2 * yaws[i + 1]! + yaws[i]!)))
  const yaws = run(0.44, { offsetMs: 1_500, yaw: 0.52 })
  assert.ok(Math.max(...yaws) > 0.46 && Math.max(...yaws) <= REACH + 1e-9)
  assert.ok(hardest(yaws) <= hardest(run(0.44)) * 1.1, `${hardest(yaws)} against ${hardest(run(0.44))}`)
  assert.ok(run(0.36, { offsetMs: 900, yaw: 0.42 }).every(yaw => yaw <= 0.36 + 1e-9), 'not before she has stayed')
})

test('put off however late, a turn sets off only after she has faced them, still', () => {
  for (let late = 0; late < 90; late += 5) {
    const controller = new SpeechHeadTurnController()
    controller.setProsody({
      utteranceId: 'u', startedAtMs: 0, durationMs: 9_000, accents: [],
      headTurns: { reach: REACH, turns: [
        { id: 'a', offsetMs: 0, untilMs: 1_600, latestMs: 3_200, yaw: 0.45, turnMs: 760, returnMs: 950 },
        { id: 'b', offsetMs: 2_700, untilMs: 5_000, latestMs: 8_000, yaw: -0.45, turnMs: 760, returnMs: 950 },
      ] },
    } as never, 0, 0)
    const yaws = Array.from({ length: 540 }, (_, i) => {
      controller.sample(i / 60, { free: true, headYaw: 0, gazeX: 0, lookX: i < late ? 0.6 : 0 })
      return controller.yaw
    })
    const across = yaws.findIndex(yaw => yaw < 0)
    assert.ok(across > 0 && yaws.slice(across - 16, across).every(yaw => yaw === 0), `${late} frames late`)
  }
})
