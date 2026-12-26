import type { SpeechHeadTurn, SpeechProsodyPlan } from '../speech/prosody'
import { MinimumJerkMotion } from '../math/minimumJerk'
import { AMBIENT_HEAD_GAZE_SHARE } from './ambientMotion'

/**
 * How far her eyes go back for a head turn, per unit of turn, so they stay on whom she talks to. More than the share
 * a look takes the head's part of it at (AMBIENT_HEAD_GAZE_SHARE.x): at that share an 11° turn was seen to take her
 * eyes along, on two figures. A full gaze turns the eye about half as far as a full turn does the head, so 2 would
 * hold them still; 1.2 reads as looking at them, and at the furthest turn stays within SPEECH_TURN_EYE_ROOM.
 */
const SPEECH_TURN_GAZE_SHARE = 1.2
/**
 * Her eyes are not pushed further to the side than this for a turn. A look the other way needs more than that: they
 * stop here, and if it stays the turn is over once she has stayed her time, rather than out again after each look.
 */
const SPEECH_TURN_EYE_ROOM = 0.6
const CROSSED_SECONDS = 0.6
/**
 * A look aside past this (eyes and head together), where it is or where it is bound, or one on its way at this speed:
 * no turn sets off in it. Her looks at whom she talks to stay within 0.24; her looks away begin at 0.35.
 */
const LOOK_ASIDE = 0.45
const LOOK_SPEED = 0.7
/** Nor while her head is still this far round the other way (about 3°): it comes back first, rather than swing across. */
const HEAD_ACROSS = 0.1
/** Once there she stays at least this long; a turn put off until there is no room for that is dropped. */
const LEAST_STAY_SECONDS = 0.5
/** She faces them, still, for at least this long between one turn and the next, however late either set off. */
const FACING_SECONDS = 0.3
/** How long a turn takes to come back when something else takes her head. */
const YIELD_SECONDS = 0.4

interface LocalTurn extends SpeechHeadTurn {
  at: number
  until: number
  latest: number
}

export interface SpeechHeadTurnMoment {
  /** She talks and nothing else has her head: no song, thought, touch, strong feeling or directed pose. */
  free: boolean
  /** Her head's turn and her eyes as everything else has them. */
  headYaw: number
  gazeX: number
  /** Where her look is bound: eyes and head together. */
  lookX: number
}

/**
 * Turns her head with what she says, over everything else that moves it, and her eyes back by as much. The rest of
 * the pose is made without knowing of it; with no turns planned, or none under way, `yaw` and `gaze` are exactly 0.
 */
export class SpeechHeadTurnController {
  yaw = 0
  gaze = 0
  private readonly motion = new MinimumJerkMotion()
  private turns: LocalTurn[] = []
  private reach = 0
  private active: LocalTurn | null = null
  private beaten = false
  /** How much later than planned the turn under way set off. */
  private late = 0
  /** When it has got there and stayed its least. */
  private stayed = 0
  /** When she is back from the last turn, or will be. */
  private backAt = Number.NEGATIVE_INFINITY
  private readonly done = new Set<string>()
  private utteranceId: string | null = null
  private crossedSince = Number.NaN
  private lastTime = Number.NaN
  private lastLook = Number.NaN

  setProsody(plan: SpeechProsodyPlan | null, playerTimeSeconds: number, wallNowMs: number = performance.now()): void {
    if (plan?.utteranceId !== this.utteranceId) this.done.clear()
    this.utteranceId = plan?.utteranceId ?? null
    const origin = plan ? playerTimeSeconds - (wallNowMs - plan.startedAtMs) / 1_000 : 0
    this.reach = plan?.headTurns?.reach ?? this.reach
    this.turns = (plan?.headTurns?.turns ?? []).map(turn => ({ ...turn, at: origin + turn.offsetMs / 1_000, until: origin + turn.untilMs / 1_000, latest: origin + (turn.latestMs ?? turn.untilMs) / 1_000 }))
    const restated = this.active && this.turns.find(turn => turn.id === this.active!.id)
    // A turn no longer planned is over: she comes back at her usual pace from wherever it has got to.
    if (restated) this.active = { ...restated, until: this.untilOf(restated) }
    else if (this.active) this.active = { ...this.active, until: Number.NEGATIVE_INFINITY }
  }

  sample(timeSeconds: number, moment: Readonly<SpeechHeadTurnMoment>): void {
    const now = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0
    const dt = Number.isFinite(this.lastTime) ? clamp(now - this.lastTime, 0, 0.05) : 0
    this.lastTime = now
    const look = moment.gazeX + moment.headYaw * AMBIENT_HEAD_GAZE_SHARE.x
    const looking = Math.max(Math.abs(look), Math.abs(moment.lookX)) > LOOK_ASIDE
      || (dt > 0 && Math.abs(look - this.lastLook) / dt > LOOK_SPEED)
    this.lastLook = look
    if (!moment.free) {
      // On her way back already, she comes the rest of it as quickly.
      if (this.active || this.backAt > now + YIELD_SECONDS) this.back(now, YIELD_SECONDS)
      for (const turn of this.turns) {
        if (turn.at <= now) this.done.add(turn.id)
      }
    } else {
      this.follow(now, looking, moment.headYaw + this.yaw)
    }
    const turn = this.motion.sample(now)
    if (turn === 0) {
      this.yaw = 0
      this.gaze = 0
      this.crossedSince = Number.NaN
      return
    }
    const side = Math.sign(turn)
    // Bounded with what already turns her head the same way.
    const base = Math.max(0, side * moment.headYaw)
    const left = this.reach > 0 ? clamp(1 - base / this.reach, 0, 1) : 0
    this.yaw = turn * left
    const furthest = Math.max(SPEECH_TURN_EYE_ROOM, Math.abs(moment.gazeX))
    const crossed = side * moment.gazeX < 0 && Math.abs(moment.gazeX - this.yaw * SPEECH_TURN_GAZE_SHARE) > furthest
    if (!crossed) this.crossedSince = Number.NaN
    else if (Number.isNaN(this.crossedSince)) this.crossedSince = now
    else if (this.active && now >= this.stayed && now - this.crossedSince > CROSSED_SECONDS) this.back(now, this.active.returnMs / 1_000)
    this.gaze = clamp(moment.gazeX - this.yaw * SPEECH_TURN_GAZE_SHARE, -furthest, furthest) - moment.gazeX
  }

  private follow(now: number, looking: boolean, headYaw: number): void {
    for (const turn of this.turns) {
      if (turn.at > now) break
      if (this.done.has(turn.id)) continue
      if (now > turn.latest - turn.turnMs / 1_000 - LEAST_STAY_SECONDS) {
        this.done.add(turn.id)
      } else if (!looking && headYaw * Math.sign(turn.yaw) > -HEAD_ACROSS && !this.active && now >= this.backAt + FACING_SECONDS) {
        this.done.add(turn.id)
        this.late = now - turn.at
        this.stayed = now + turn.turnMs / 1_000 + LEAST_STAY_SECONDS
        this.active = { ...turn, until: this.untilOf(turn) }
        this.beaten = false
        this.toward(now, turn.yaw, turn.turnMs / 1_000)
      }
    }
    const active = this.active
    if (!active) return
    if (now >= active.until) {
      this.back(now, active.returnMs / 1_000)
    } else if (active.beat && !this.beaten && now >= active.at + (active.beat.offsetMs - active.offsetMs) / 1_000) {
      this.beaten = true
      // Only once she is there and has stayed: a turn that set off late is not hurried by it.
      if (now >= this.stayed && !looking) this.toward(now, active.beat.yaw, 0.34)
    }
  }

  private untilOf(turn: LocalTurn): number {
    return Math.max(this.stayed, Math.min(turn.latest, turn.until + this.late))
  }

  /** Bound within the reach from the start: stopped at it on the way, she would jerk. */
  private toward(now: number, yaw: number, seconds: number): void {
    this.motion.retarget(now, clamp(yaw, -this.reach, this.reach), seconds)
  }

  private back(now: number, seconds: number): void {
    this.active = null
    this.backAt = now + seconds
    this.motion.retarget(now, 0, seconds)
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
