import type { GlanceChoice, GlanceMoment, GlancePicker, PlayerDirection } from '../figureDirection'
import { MinimumJerkMotion } from '../math/minimumJerk'

export interface AmbientPose {
  angleX: number
  angleY: number
  angleZ: number
  body: number
  eyeX: number
  eyeY: number
}

/** Normalized rig-space, not physiological degrees or scene perception. */
export const AMBIENT_HEAD_GAZE_SHARE = { x: 0.62, y: 0.55 } as const

/**
 * Share of a look's travel that is not covered by the move itself but glided
 * through slowly over the hold that follows, so a held look keeps settling
 * instead of parking dead still until the next one.
 */
export const LOOK_GLIDE_SHARE = { min: 0.1, max: 0.16 } as const

export const EYE_SACCADE_FLOOR_SECONDS = 0.17
export const EYE_SACCADE_SECONDS_PER_UNIT = 0.05

/**
 * Looks about: the picker says where the eyes go, when, and in what manner;
 * this moves them there, recruits the head (and, if the manner says, its roll
 * and the torso) as far as the look reaches, staggers the axes, and glides the
 * rest of the way over the hold.
 */
export class AmbientMotionController {
  private readonly picker: GlancePicker
  private readonly gazeX = new MinimumJerkMotion()
  private readonly gazeY = new MinimumJerkMotion()
  private readonly headX = new MinimumJerkMotion()
  private readonly headY = new MinimumJerkMotion()
  private readonly headZ = new MinimumJerkMotion()
  private readonly body = new MinimumJerkMotion()
  // The slow remainder of each look, played across its whole hold.
  private readonly glideX = new MinimumJerkMotion()
  private readonly glideY = new MinimumJerkMotion()
  private readonly glideZ = new MinimumJerkMotion()
  private readonly glideBody = new MinimumJerkMotion()
  private readonly output: AmbientPose = {
    angleX: 0,
    angleY: 0,
    angleZ: 0,
    body: 0,
    eyeX: 0,
    eyeY: 0,
  }

  private initialized = false
  private enabled = false
  private nextPoseAt = Number.POSITIVE_INFINITY
  private targetX = 0
  private targetY = 0

  /** `random` is shared with the picker, which draws from it first for each look. */
  constructor(direction: Pick<PlayerDirection, 'createGlancePicker'>, private readonly random: () => number = Math.random) {
    this.picker = direction.createGlancePicker(random)
  }

  private speaking = false
  /** The turn edge the next look answers: starting to speak, or done. */
  private turn: 'start' | 'end' | null = null

  sample(timeSeconds: number, enabled: boolean, speaking = false): Readonly<AmbientPose> {
    if (speaking !== this.speaking && this.initialized && this.enabled && enabled) {
      this.turn = speaking ? 'start' : 'end'
      const now = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0
      this.nextPoseAt = Math.min(this.nextPoseAt, now + this.picker.turnDelaySeconds(speaking))
    }
    this.speaking = speaking
    const now = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0
    if (!this.initialized) {
      this.initialized = true
      this.enabled = enabled
      if (enabled) this.nextPoseAt = now + this.picker.firstDelaySeconds()
    }
    this.resolve(now)
    if (enabled !== this.enabled) {
      this.enabled = enabled
      if (enabled) {
        this.nextPoseAt = now + this.picker.resumeDelaySeconds()
      } else {
        this.gazeX.retarget(now, 0, 0.35)
        this.gazeY.retarget(now, 0, 0.35)
        this.headX.retarget(now, 0, 0.65)
        this.headY.retarget(now, 0, 0.65)
        this.headZ.retarget(now, 0, 0.65)
        this.body.retarget(now, 0, 0.85)
        this.glideX.retarget(now, 0, 0.65)
        this.glideY.retarget(now, 0, 0.65)
        this.glideZ.retarget(now, 0, 0.65)
        this.glideBody.retarget(now, 0, 0.85)
        this.nextPoseAt = Number.POSITIVE_INFINITY
      }
    }
    // Resolve at scheduled times, not the late frame
    let steps = 0
    while (now >= this.nextPoseAt && steps < 8) {
      this.beginLook(this.nextPoseAt)
      steps += 1
    }
    if (enabled && now >= this.nextPoseAt)
      this.nextPoseAt = now + this.picker.lateDelaySeconds()
    return this.resolve(now)
  }

  /** Where her look is, or is on its way to: eyes and head together. */
  getLookX(): number {
    return this.targetX
  }

  private beginLook(now: number): void {
    this.resolve(now)
    const moment: GlanceMoment = { turn: this.turn, speaking: this.speaking, gazeX: this.targetX, gazeY: this.targetY }
    this.turn = null
    const choice: GlanceChoice = this.picker.choose(moment)
    this.targetX = choice.gazeX
    this.targetY = choice.gazeY
    const manner = choice.manner

    const eccentricity = Math.hypot(this.targetX, this.targetY * 0.8)
    const recruitment = smoothstep((eccentricity - 0.12) / 0.8)
    const headShare = (0.22 + 0.72 * recruitment) * this.range(0.86, 1)
    const x = this.targetX * headShare * manner.turnShare
    const y = this.targetY * (0.35 + 0.5 * recruitment)
    const headTravel = Math.hypot(x - this.output.angleX, y - this.output.angleY)
    const eyeTravel = Math.hypot(
      this.targetX - this.gazeX.value,
      this.targetY - this.gazeY.value,
    )
    const eyeDuration =
      EYE_SACCADE_FLOOR_SECONDS +
      Math.min(1.8, eyeTravel) * EYE_SACCADE_SECONDS_PER_UNIT
    const headDuration = (0.36 + Math.sqrt(headTravel) * this.range(0.42, 0.6)) * manner.pace
    const latency = this.range(0.045, 0.13)
    this.gazeX.retarget(now, this.targetX, eyeDuration)
    this.gazeY.retarget(now, this.targetY, eyeDuration)
    const glideShare = this.range(LOOK_GLIDE_SHARE.min, LOOK_GLIDE_SHARE.max)
    const glideX = (x - this.output.angleX) * glideShare
    const glideY = (y - this.output.angleY) * glideShare
    // The axes do not start and stop together: the turn leads, the nod comes
    // a touch later and slower, the tilt later still, and the torso last.
    const pitchLag = this.range(0.04, 0.12)
    const rollLag = this.range(0.12, 0.26)
    this.headX.retarget(now, clamp(x - glideX, -1, 1), headDuration, latency)
    this.headY.retarget(now, clamp(y - glideY, -1, 1), headDuration * 1.12, latency + pitchLag)
    let bodyDuration = 0
    let glideZ = Number.NaN
    let glideBody = Number.NaN
    if (manner.rollAndTorso) {
      const fresh = this.range(-0.34, 0.34) * manner.rollScale
      const walk = manner.rollWalk
      const reach = manner.rollReach
      const roll =
        clamp((this.output.angleZ + x * 0.09) * walk + fresh * Math.sqrt(1 - walk * walk), -reach, reach) - x * 0.09
      glideZ = (roll - this.output.angleZ) * glideShare
      this.headZ.retarget(now, clamp(roll - glideZ, -1, 1), headDuration * manner.rollPace, latency + rollLag)
      // The torso's larger travel gets its time instead of being accelerated
      // to catch up.
      const bodyTarget =
        x * this.range(0.3 + recruitment * 0.3, 0.5 + recruitment * 0.22) +
        this.range(-0.07, 0.07)
      bodyDuration = Math.max(
        headDuration * 1.3,
        0.5 + Math.sqrt(Math.abs(bodyTarget - this.output.body)) * 0.8,
      )
      glideBody = (bodyTarget - this.output.body) * glideShare
      this.body.retarget(now, clamp(bodyTarget - glideBody, -1, 1), bodyDuration, latency + rollLag + 0.06)
    }
    const hold = this.picker.holdSeconds(moment, choice)
    this.nextPoseAt =
      now +
      Math.max(
        headDuration * 1.12 + latency + pitchLag,
        manner.waitForRoll ? headDuration * 1.35 + latency + rollLag : 0,
        manner.waitForTorso ? bodyDuration + latency + rollLag + 0.06 : 0,
        eyeDuration,
      ) +
      hold
    // The remainder outlasts the look, so it is still settling when the next
    // look takes over from it and the head never parks.
    const glideDuration = (this.nextPoseAt - now) * 1.3
    this.glideX.retarget(now, glideX, glideDuration, latency)
    this.glideY.retarget(now, glideY, glideDuration, latency + pitchLag)
    if (Number.isFinite(glideZ)) this.glideZ.retarget(now, glideZ, glideDuration, latency + rollLag)
    if (Number.isFinite(glideBody)) this.glideBody.retarget(now, glideBody, glideDuration, latency + rollLag + 0.06)
  }

  private resolve(now: number): Readonly<AmbientPose> {
    this.output.angleX = clamp(this.headX.sample(now) + this.glideX.sample(now), -1, 1)
    this.output.angleY = clamp(this.headY.sample(now) + this.glideY.sample(now), -1, 1)
    this.output.angleZ = clamp(this.headZ.sample(now) + this.glideZ.sample(now), -1, 1)
    this.output.body = clamp(this.body.sample(now) + this.glideBody.sample(now), -1, 1)
    this.output.eyeX = clamp(
      this.gazeX.sample(now) - this.output.angleX * AMBIENT_HEAD_GAZE_SHARE.x,
      -1,
      1,
    )
    this.output.eyeY = clamp(
      this.gazeY.sample(now) - this.output.angleY * AMBIENT_HEAD_GAZE_SHARE.y,
      -1,
      1,
    )
    return this.output
  }

  private range(min: number, max: number): number {
    return min + (max - min) * this.unit()
  }

  private unit(): number {
    const value = this.random()
    return Number.isFinite(value) ? clamp(value, 0, 1 - Number.EPSILON) : 0.5
  }
}

function smoothstep(value: number): number {
  const u = clamp(value, 0, 1)
  return u * u * (3 - 2 * u)
}
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
