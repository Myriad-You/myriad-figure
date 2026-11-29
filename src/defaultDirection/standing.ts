import type { StandingPolicy } from '../figureDirection'
import type { RigBearing } from '../motion/bearing'

/** One neutral way of standing, whatever her mood. */
export const NEUTRAL_BEARING: Readonly<Omit<RigBearing, 'revision'>> = {
  expression: 'steady',
  posture: 'neutral',
  motionEnergy: 1,
  attention: 0.5,
}

export const NEUTRAL_STANDING: StandingPolicy = { bearing: () => ({ ...NEUTRAL_BEARING, revision: 0 }) }
