import type { GlanceChoice, GlanceManner, GlanceMoment, GlancePicker } from '../figureDirection'

/** How far a glance aside goes, in rig space. */
export const GLANCE_ASIDE = { x: 0.3, y: 0.06 } as const
/** How long each look is held: at rest, and while she talks. */
export const GLANCE_HOLD_SECONDS = { idle: 3, speaking: 1 } as const

/** Eyes, a head turn and a nod; no roll, no torso, the same whether she talks or not. */
export const PLAIN_GLANCE: Readonly<GlanceManner> = { turnShare: 1, pace: 1, rollAndTorso: false, rollScale: 0, rollWalk: 0, rollReach: 0, rollPace: 1, waitForRoll: false, waitForTorso: false }

/**
 * A plain periodic glance: she looks a little to one side, back at them, a little
 * to the other side, back, each held a few seconds (shorter while she talks).
 * Eyes and head only (PLAIN_GLANCE); the torso stays.
 */
export class PeriodicGlancePicker implements GlancePicker {
  private turn = 0

  firstDelaySeconds(): number {
    return 1.5
  }

  resumeDelaySeconds(): number {
    return 0.5
  }

  turnDelaySeconds(): number {
    return 0.2
  }

  lateDelaySeconds(): number {
    return 1
  }

  choose(): GlanceChoice {
    const turn = this.turn
    this.turn += 1
    // 0: aside to one side, 1: back, 2: aside to the other, 3: back.
    if (turn % 2 === 1) return { gazeX: 0, gazeY: 0, manner: PLAIN_GLANCE }
    const side = turn % 4 === 0 ? 1 : -1
    return { gazeX: side * GLANCE_ASIDE.x, gazeY: GLANCE_ASIDE.y, manner: PLAIN_GLANCE }
  }

  holdSeconds(moment: Readonly<GlanceMoment>): number {
    return moment.speaking ? GLANCE_HOLD_SECONDS.speaking : GLANCE_HOLD_SECONDS.idle
  }
}
