import type { PoseKey } from '../anime25drig/poseGate'
import type { GrooveMotif } from '../figureDirection'
import type { BehaviorQuality } from '../motion/behavior'
import type { MusicMode, MusicMotionSignal } from './musicSignal'
import assert from 'node:assert/strict'
import test from 'node:test'
import { IDENTITY_DRIVER } from '@myriad-you/figure-player'
import { PoseResponseController } from '@myriad-you/figure-player/internals'
import { POSE_KEY_DRIVER_FIELDS } from '../anime25drig/poseGate'
import { BeatNodChoreographer } from '../defaultDirection/groove'
import { MUSIC_QUALITY } from '../motion/musicReaction'
import { musicSignalAt } from './musicSignal.test-support'
import { SingingGrooveController } from './singingGroove'

function play(
  options: {
    fps?: number
    duration?: number
    track?: string
    signal?: (time: number) => MusicMotionSignal | null
    mode?: (time: number) => MusicMode
    quality?: Readonly<BehaviorQuality>
  } = {},
) {
  const fps = options.fps ?? 60
  const controller = new SingingGrooveController(new BeatNodChoreographer())
  controller.setTrack(options.track ?? 'music-test')
  controller.setArmMotion(true)
  const response = new PoseResponseController()
  const current = { ...IDENTITY_DRIVER }
  const samples = []
  for (let frame = 0; frame <= (options.duration ?? 30) * fps; frame++) {
    const t = frame / fps
    const mode = options.mode?.(t) ?? 'listen'
    const signal = options.signal ? options.signal(t) : musicSignalAt(t)
    const raw = {
      ...controller.sample(
        t,
        true,
        signal,
        options.quality ?? MUSIC_QUALITY[mode],
        mode,
      ),
    }
    response.step(current, { ...IDENTITY_DRIVER, ...asDriverPatch(raw) }, frame ? 1 / fps : 0)
    samples.push({ t, ...current, raw })
  }
  return samples
}

/** A pose source's sample as the driver fields it moves. */
function asDriverPatch(pose: object): Record<string, number> {
  return Object.fromEntries(Object.entries(pose).map(([key, value]) => [POSE_KEY_DRIVER_FIELDS[key as PoseKey] ?? key, value]))
}

test('full-body listening spans several beats with smooth shoulder and arm crossings', () => {
  for (const bpm of [60, 100, 120, 180, 200]) {
    const samples = play({
      fps: 120,
      duration: 40,
      signal: (t) => musicSignalAt(t, { bpm }),
    }).slice(600)
    for (const [key, minimumRange] of [
      ['body', 1],
      ['armPos', 0.35],
    ] as const) {
      const values = samples.map((s) => s.raw[key])
      assert.ok(
        Math.max(...values) - Math.min(...values) > minimumRange,
        `${bpm} ${key} excursion`,
      )
    }
    for (const key of ['body', 'armY', 'armPos'] as const) {
      let acceleration = 0
      for (let i = 2; i < samples.length; i++) {
        assert.ok(Math.abs(samples[i].raw[key]) < 1.2)
        acceleration = Math.max(
          acceleration,
          Math.abs(
            samples[i].raw[key] -
              2 * samples[i - 1].raw[key] +
              samples[i - 2].raw[key],
          ) *
            120 ** 2,
        )
      }
      assert.ok(acceleration < 22, `${bpm} ${key} acceleration ${acceleration}`)
    }
  }
})

test('changing motif mid-transition carries its velocity and acceleration', () => {
  // A choreographer that moves to the next of these motifs each time it is asked.
  const motifs: GrooveMotif[] = [
    { roll: 0.82, yaw: 0.24, torso: 0.8, offset: 0.1, nods: 0.8 },
    { roll: 0.52, yaw: 0.45, torso: 0.65, offset: -0.3, nods: 0.55 },
    { roll: 0.36, yaw: 0.24, torso: 0.9, offset: 0.2, nods: 1 },
    { roll: 0.16, yaw: 0.12, torso: 0.18, offset: -0.8, nods: 0.25 },
  ]
  let asked = 0
  const controller = new SingingGrooveController({
    setTrack: () => {},
    motif: () => motifs[asked++ % motifs.length]!,
    nod: () => null,
  })
  const chooseMotif = (now: number, bpm: number) =>
    controller.sample(now, true, musicSignalAt(now, { bpm }), undefined, 'listen')
  const state = controller as unknown as {
    motifMotion: Record<
      string,
      {
        sample: (now: number) => number
        value: number
        velocity: number
        acceleration: number
      }
    >
  }
  chooseMotif(0, 100)
  for (const time of [0.3, 0.5, 0.8]) {
    const before = Object.fromEntries(
      Object.entries(state.motifMotion).map(([key, motion]) => {
        motion.sample(time)
        return [key, [motion.value, motion.velocity, motion.acceleration]]
      }),
    )
    chooseMotif(time, 180)
    for (const [key, motion] of Object.entries(state.motifMotion)) {
      motion.sample(time)
      for (const [i, value] of [
        motion.value,
        motion.velocity,
        motion.acceleration,
      ].entries()) {
        assert.ok(
          Math.abs(value - before[key][i]) < 1e-9,
          `${key} derivative ${i}`,
        )
}
    }
  }
})

test('body and head retain visible range without allocating a face reaction', () => {
  const samples = play().slice(180)
  const span = (key: 'bodyLean' | 'headRoll' | 'headYaw') =>
    Math.max(...samples.map((s) => s[key])) -
    Math.min(...samples.map((s) => s[key]))
  assert.ok(span('bodyLean') > 0.8)
  assert.ok(span('headRoll') > 0.9)
  assert.ok(span('headYaw') > 0.3)
  for (const sample of samples) {
    assert.equal(sample.raw.eyeX, 0)
    assert.equal(sample.raw.brow, 0)
    assert.ok(sample.headPitch > -0.21 && sample.headPitch < 0.18)
    assert.ok(Math.abs(sample.headRoll) < 1)
  }
})

test('sway responds to music tempo, not only amplitude or an independent timer', () => {
  const slow = play({ signal: (t) => musicSignalAt(t, { bpm: 80 }) })
  const fast = play({ signal: (t) => musicSignalAt(t, { bpm: 110 }) })
  const difference =
    slow
      .slice(180)
      .reduce((sum, s, i) => sum + Math.abs(s.bodyLean - fast[i + 180].bodyLean), 0) /
    (slow.length - 180)
  assert.ok(difference > 0.15, `tempo has no effect: ${difference}`)
})

test('director extent reaches the actual body, not only the planned quality', () => {
  const compact = play({ quality: { ...MUSIC_QUALITY.listen, extent: 0.8 } })
  const expansive = play({ quality: { ...MUSIC_QUALITY.listen, extent: 1.3 } })
  const range = (samples: ReturnType<typeof play>) =>
    Math.max(...samples.map((s) => s.bodyLean)) -
    Math.min(...samples.map((s) => s.bodyLean))
  assert.ok(range(expansive) > range(compact) * 1.5)
})

test('measured silence settles but unavailable audio remains quiet listening', () => {
  const silent = play({
    duration: 15,
    signal: (t) =>
      musicSignalAt(
        t,
        t > 7
          ? {
              audio: { energy: 0, bass: 0, pulse: 0, presence: 0 },
              bpm: 0,
            }
          : {},
      ),
  })
  const unknown = play({
    duration: 15,
    signal: (t) => musicSignalAt(t, { audio: null, bpm: 0 }),
  })
  assert.ok(
    Math.max(...silent.slice(11 * 60).map((s) => Math.abs(s.bodyLean))) < 0.001,
  )
  assert.ok(
    Math.max(...unknown.slice(11 * 60).map((s) => Math.abs(s.bodyLean))) > 0.003,
  )
})

test('stale audio evidence fades instead of predicting forever', () => {
  const frozen = musicSignalAt(5)
  const samples = play({
    duration: 10,
    signal: (t) => (t < 5 ? musicSignalAt(t) : frozen),
  })
  assert.ok(Math.abs(samples.at(-1)!.bodyLean) < 0.001)
})

test('phrase preparation starts before the vocal and releases after it', () => {
  const phrase = { start: 2, end: 4, confidence: 0.95 }
  const sung = play({
    duration: 6,
    mode: () => 'sing',
    signal: (t) => musicSignalAt(t, { phrase }),
  })
  const listening = play({ duration: 6 })
  assert.ok(
    sung[Math.round(1.96 * 60)].headPitch >
      listening[Math.round(1.96 * 60)].headPitch + 0.02,
  )
  assert.ok(sung[4 * 60].raw.armY > listening[4 * 60].raw.armY + 0.1)
  assert.ok(sung[5 * 60].headPitch < sung[4 * 60].headPitch)
})

test('silence, resuming and mode replacement preserve actual pose continuity', () => {
  const samples = play({
    duration: 18,
    mode: (t) => (t < 6 ? 'sing' : t < 10 ? 'settle' : 'listen'),
  })
  let maxStep = 0
  for (let i = 1; i < samples.length; i++) {
    for (const key of ['headYaw', 'headPitch', 'headRoll', 'bodyLean'] as const) {
      maxStep = Math.max(
        maxStep,
        Math.abs(samples[i][key] - samples[i - 1][key]),
      )
    }
  }
  assert.ok(maxStep < 0.07, `pose step ${maxStep}`)
  assert.ok(Math.abs(samples[9 * 60].bodyLean) < 0.005)
  assert.ok(
    Math.abs(samples[6 * 60].bodyLean) > 0.01,
    'does not reset to origin on handoff',
  )
})

test('30, 60, and 120 fps keep the same slow musical movement', () => {
  const sample = (t: number) =>
    musicSignalAt(Math.floor((t + 1e-9) / 0.025) * 0.025)
  const reference = play({ fps: 120, duration: 24, signal: sample })
  for (const fps of [30, 60]) {
    const actual = play({ fps, duration: 24, signal: sample })
    const error =
      actual.reduce(
        (sum, s, i) => sum + Math.abs(s.bodyLean - reference[(i * 120) / fps].bodyLean),
        0,
      ) / actual.length
    assert.ok(error < 0.045, `${fps} fps differs ${error}`)
  }
})

test('losing the lock is not losing the music', () => {
  const BPM = 150
  const lockedPeriod = (60 * 8) / BPM
  const fallbackPeriod = 1 / 0.18

  const uncertain = (time: number) =>
    musicSignalAt(time, {
      bpm: BPM,
      confidence: time < 10 ? 0.6 : 0.2 + 0.05 * Math.sin(time * Math.PI * 2),
    })

  const samples = play({ duration: 50, signal: uncertain }).filter(
    (sample) => sample.t > 20,
  )
  const crossings: number[] = []
  for (let i = 1; i < samples.length; i += 1) {
    if (samples[i - 1]!.raw.angleZ <= 0 && samples[i]!.raw.angleZ > 0) {
      crossings.push(samples[i]!.t)
    }
  }
  assert.ok(crossings.length > 2, 'no roll oscillation to measure')
  const period = (crossings.at(-1)! - crossings[0]!) / (crossings.length - 1)

  assert.ok(
    Math.abs(period - lockedPeriod) < Math.abs(period - fallbackPeriod),
    `roll period ${period}s sits nearer the fallback ${fallbackPeriod}s than the tempo ${lockedPeriod}s it had agreed on`,
  )
})
