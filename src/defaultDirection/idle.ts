import type { RandomActionName } from '../anime25drig/randomAction'
import type { IdleActionChoice, IdlePicker } from '../figureDirection'

/** The clips she plays, in this order, round and round. */
export const IDLE_ROTATION: readonly RandomActionName[] = ['postureShift', 'headDrift', 'smile', 'shoulderEase', 'curiousTilt', 'softBlink']
/** The rest after each clip, in turn: the clips come four to seven seconds apart. */
export const IDLE_RESTS: readonly number[] = [4, 5.5, 7, 5]
const CLIP_SECONDS = 2.8

/** Idle life as a fixed rotation: each clip at its plain strength, the side alternating, no mood. */
export class RotatingIdlePicker implements IdlePicker {
  private turn = 0

  firstDelaySeconds(): number {
    return 2
  }

  resumeDelaySeconds(displaced: boolean): number {
    return displaced ? 1.5 : 0.4
  }

  choose(): IdleActionChoice {
    const turn = this.turn
    this.turn += 1
    return {
      action: IDLE_ROTATION[turn % IDLE_ROTATION.length]!,
      durationSeconds: CLIP_SECONDS,
      direction: turn % 2 === 0 ? 1 : -1,
      intensity: 1,
      mood: null,
      restSeconds: IDLE_RESTS[turn % IDLE_RESTS.length]!,
    }
  }
}
