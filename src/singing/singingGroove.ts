import type { GrooveChoreographer, GrooveMotif } from '../figureDirection'
import type { BehaviorQuality } from '../motion/behavior'
import type { MusicMode, MusicMotionSignal } from './musicSignal'
import { MinimumJerkMotion } from '../math/minimumJerk'
import {
  MUSIC_PHRASE_PREPARATION_SECONDS,
  MUSIC_PHRASE_RELEASE_SECONDS,
} from './musicPhrases'

export interface SingingGroovePose {
  angleX: number
  angleY: number
  angleZ: number
  body: number
  armY: number
  armPos: number
  eyeX: number
  brow: number
}

const ZERO: SingingGroovePose = {
  angleX: 0,
  angleY: 0,
  angleZ: 0,
  body: 0,
  armY: 0,
  armPos: 0,
  eyeX: 0,
  brow: 0,
}
/** The motif a groove starts from, before any is chosen. */
export const FIRST_GROOVE_MOTIF: Readonly<GrooveMotif> = { roll: 0.8, yaw: 0.3, torso: 0.76, offset: 0, nods: 0.7 }
const MOTIF_KEYS = Object.keys(FIRST_GROOVE_MOTIF) as (keyof GrooveMotif)[]
const TAU = Math.PI * 2

const MANNER_REST = {
  extent: 1.08,
  density: 0.7,
  asymmetry: 0.36,
  directness: 0.58,
  fluidity: 0.92,
}
const MANNER_KEYS = Object.keys(MANNER_REST) as (keyof typeof MANNER_REST)[]
const MODE_RATE = 7

const LOCK_CONFIDENCE = 0.45

const TEMPO_RELEASE_AMPLITUDE = 0.05

export const ENTRY_HELD_BACK_SHARE = 0.25
const ENTRY_ON_TEMPO_WITHIN = 0.05
export const ENTRY_OFF_TEMPO_BEYOND = 0.25

/** Catching up is a transition, not a jump. */
export const MAX_PHASE_CATCHUP = 0.35

export class SingingGrooveController {
  private readonly output = { ...ZERO }
  private readonly nod = new MinimumJerkMotion()
  private lastTime = Number.NaN
  private observedAt = Number.NaN
  private sampleTime = Number.NaN
  private phase = 0
  private frequency = 0.22
  private amplitude = 0
  private amplitudeDrive = 0
  private energyEnvelope = 0
  private phaseCorrection = 0
  private participation = 0
  private phraseAmount = 0
  private modeAmount = 0
  private nodReleaseAt = Number.POSITIVE_INFINITY
  private nodRecovery = 0.6
  private swayBeats: 4 | 8 = 4
  private readonly motifMotion = Object.fromEntries(
    MOTIF_KEYS.map((key) => {
      const motion = new MinimumJerkMotion()
      motion.retarget(-2, FIRST_GROOVE_MOTIF[key], 1)
      motion.sample(0)
      return [key, motion]
    }),
  ) as Record<keyof GrooveMotif, MinimumJerkMotion>

  private lastPhraseStart = Number.NaN
  private trackId: string | null = null
  private armMotion = false
  private lockedFrequency = 0
  private onTempo = 1
  private readonly manner = { ...MANNER_REST }

  constructor(private readonly choreographer: GrooveChoreographer) {}

  setArmMotion(enabled: boolean): void {
    this.armMotion = enabled
  }

  setTrack(trackId: string | null): void {
    if (trackId === this.trackId) return
    this.trackId = trackId
    this.choreographer.setTrack(trackId)
    this.sampleTime = Number.NaN
    this.observedAt = Number.NaN
    this.lastPhraseStart = Number.NaN
    // The body phase and the in-flight nod belong to the body, not the track.
  }

  sample(
    timeSeconds: number,
    enabled: boolean,
    signal: Readonly<MusicMotionSignal> | null,
    quality?: Readonly<BehaviorQuality>,
    mode: MusicMode = 'listen',
  ): Readonly<SingingGroovePose> {
    const now = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0
    const dt = Number.isFinite(this.lastTime)
      ? clamp(now - this.lastTime, 0, 0.1)
      : 0
    this.lastTime = now
    const fresh =
      signal !== null && signal.sampleTimeSeconds !== this.sampleTime
    if (fresh) {
      this.sampleTime = signal.sampleTimeSeconds
      this.observedAt = now
    }
    const age = Number.isFinite(this.observedAt)
      ? now - this.observedAt
      : Infinity
    const freshness = 1 - smooth((age - 0.15) / 0.3)
    const evidence = signal?.beatFrame
    const confidence = enabled ? (evidence?.confidence ?? 0) * freshness : 0
    const locked = confidence >= LOCK_CONFIDENCE && (evidence?.bpm ?? 0) > 0
    const bpm = locked ? evidence!.bpm : 0
    const mediaTime = signal
      ? signal.sampleTimeSeconds + Math.min(age, 0.15)
      : 0
    const beatPosition =
      evidence && bpm > 0
        ? evidence.beatCount +
          evidence.beatPhase +
          (Math.min(age, 0.15) * bpm) / 60
        : 0
    // Unavailable audio permits quiet listening, but never invents a beat.
    const energy = signal
      ? (signal.audio?.energy ?? (mode === 'sing' ? 0.38 : 0.1)) * freshness
      : 0
    const active = enabled && mode !== 'settle'
    // A drum transient belongs to the accent planner, not to the radius of
    // an already moving head. Retain musical energy across short beat gaps.
    this.energyEnvelope = approach(
      this.energyEnvelope,
      energy,
      dt,
      energy > this.energyEnvelope ? 8 : 1.2,
    )
    // Enter cautiously, but never contract the whole body when a running
    // beat estimate is corrected. Only a real release resets participation.
    this.participation = active
      ? Math.max(this.participation, this.onTempo)
      : approach(this.participation, 0, dt, 3)
    const targetAmplitude =
      (active ? smooth(this.energyEnvelope / 0.55) : 0) *
      mix(ENTRY_HELD_BACK_SHARE, 1, this.participation)
    this.amplitudeDrive = approach(this.amplitudeDrive, targetAmplitude, dt, 6)
    this.amplitude = approach(this.amplitude, this.amplitudeDrive, dt, 6)
    this.modeAmount = approach(
      this.modeAmount,
      mode === 'sing' ? 1 : mode === 'hum' ? 0.4 : 0,
      dt,
      MODE_RATE,
    )
    for (const key of MANNER_KEYS) {
      this.manner[key] = approach(
        this.manner[key],
        quality?.[key] ?? MANNER_REST[key],
        dt,
        MODE_RATE,
      )
    }

    const phraseStart = signal?.phrase?.start
    const phraseChanged =
      phraseStart !== undefined && phraseStart !== this.lastPhraseStart
    const motif = active ? this.choreographer.motif(now, bpm, phraseChanged) : null
    if (motif) {
      // Carry value, velocity and acceleration through phrase revisions and
      // track changes. Two beats (bounded in wall time) let the body finish
      // a gesture rather than restarting its transition at every lyric line.
      const travel = bpm > 0 ? clamp(120 / bpm, 1, 1.6) : 1.3
      for (const key of MOTIF_KEYS)
        this.motifMotion[key].retarget(now, motif[key], travel)
      if (phraseStart !== undefined) this.lastPhraseStart = phraseStart
    }
    const roll = this.motifMotion.roll.sample(now)
    const yaw = this.motifMotion.yaw.sample(now)
    const torso = this.motifMotion.torso.sample(now)
    const offset = this.motifMotion.offset.sample(now)

    // Soft coupling permits a stable phase preference instead of snapping on each onset.
    if (bpm > 118) this.swayBeats = 8
    else if (bpm > 0 && bpm < 106) this.swayBeats = 4
    if (locked) {
      this.lockedFrequency = bpm / (60 * this.swayBeats)
    } else if (confidence <= 0 && this.amplitude < TEMPO_RELEASE_AMPLITUDE) {
      this.lockedFrequency = 0
    }
    const targetFrequency = this.lockedFrequency
      ? this.lockedFrequency
      : 0.18 * clamp((quality?.tempo ?? 0.82) / 0.82, 0.7, 1.25)
    const retiming =
      targetFrequency > 1e-6
        ? clamp(
            Math.abs(targetFrequency - this.frequency) / targetFrequency,
            0,
            1,
          )
        : 0
    this.onTempo =
      1 -
      smooth(
        (retiming - ENTRY_ON_TEMPO_WITHIN) /
          (ENTRY_OFF_TEMPO_BEYOND - ENTRY_ON_TEMPO_WITHIN),
      )
    this.frequency = approach(this.frequency, targetFrequency, dt, 2)
    this.phase += dt * this.frequency * (active ? 1 : this.amplitude)
    let correction = 0
    if (locked && active) {
      const error = wrap(beatPosition / this.swayBeats + 0.12 - this.phase)
      correction = clamp(
        (error * 0.75 * confidence) / Math.max(this.frequency, 1e-6),
        -MAX_PHASE_CATCHUP,
        MAX_PHASE_CATCHUP,
      )
    }
    this.phaseCorrection = approach(this.phaseCorrection, correction, dt, 2)
    this.phase +=
      this.phaseCorrection * this.frequency * dt * (active ? 1 : this.amplitude)
    this.phase %= 1

    if (now >= this.nodReleaseAt) {
      this.nod.retarget(this.nodReleaseAt, 0, this.nodRecovery)
      this.nodReleaseAt = Infinity
    }
    this.nod.sample(now)
    const nod = active && energy > 0.08
      ? this.choreographer.nod({
          nowSeconds: now,
          bpm,
          position: beatPosition,
          confidence,
          onset: fresh && !!evidence?.onset,
          pulse: signal?.audio?.pulse ?? 0,
          quality,
        })
      : null
    if (nod) {
      this.nod.retarget(now, -nod.depth, nod.leadSeconds)
      this.nodReleaseAt = now + nod.leadSeconds
      this.nodRecovery = nod.recoverySeconds
    }
    const phrase = signal?.phrase
    let phraseTarget = 0
    if (active && phrase) {
      const attack = smooth(
        (mediaTime - phrase.start + MUSIC_PHRASE_PREPARATION_SECONDS) /
          MUSIC_PHRASE_PREPARATION_SECONDS,
      )
      const release =
        1 - smooth((mediaTime - phrase.end) / MUSIC_PHRASE_RELEASE_SECONDS)
      phraseTarget = attack * release * phrase.confidence
    }
    this.phraseAmount = approach(this.phraseAmount, phraseTarget, dt, 12)
    const density = clamp(this.manner.density, 0.2, 1.5)
    const asymmetry = clamp(this.manner.asymmetry, 0, 1.4)
    const extent =
      this.amplitude *
      (0.82 + 0.18 * this.modeAmount) *
      clamp(this.manner.extent / 1.08, 0.6, 1.2)
    const torsoWave = Math.sin(TAU * this.phase)
    const headDelay = 0.06 + clamp(this.manner.fluidity, 0.2, 1.4) * 0.075
    const headWave = Math.sin(TAU * (this.phase - this.frequency * headDelay))
    const arc = Math.sin(TAU * (this.phase - 0.16))
    this.output.body = extent * (torsoWave * torso + offset * 0.12)
    this.output.angleZ =
      extent * (headWave * roll + offset * (0.3 + asymmetry * 0.2))
    this.output.angleX =
      extent *
      ((arc * yaw * clamp(this.manner.directness, 0.3, 1.2)) / 0.58 +
        offset * 0.14)
    this.output.angleY =
      extent *
      (this.nod.value +
        this.phraseAmount * 0.13 +
        this.modeAmount * 0.025 +
        arc * 0.025 * density)
    // Arms swing with the torso a little behind it; the pendulum adds the
    // follow-through. A squared wave has no cusp at the centre crossing.
    const armWave = Math.sin(TAU * (this.phase - this.frequency * 0.18))
    const armExtent = extent * clamp(torso / 0.8, 0.2, 1.15)
    this.output.armY = this.armMotion
      ? armExtent * (armWave * armWave * 0.15 + this.phraseAmount * 0.2)
      : 0
    this.output.armPos = this.armMotion
      ? armExtent * (-armWave * 0.3 + offset * 0.1)
      : 0
    this.output.eyeX = 0
    this.output.brow = 0
    return this.output
  }
}

function approach(
  value: number,
  target: number,
  dt: number,
  rate: number,
): number {
  return target + (value - target) * Math.exp(-dt * rate)
}
function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
function smooth(value: number): number {
  const t = clamp(value, 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
function wrap(value: number): number {
  return ((((value + 0.5) % 1) + 1) % 1) - 0.5
}
