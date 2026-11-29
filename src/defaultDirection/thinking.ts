import type { ThinkingMotionPose } from '../anime25drig/thinkingMotion'
import type { ThinkingPicker, ThinkingShift } from '../figureDirection'

/**
 * Looking up and away to think: eyes raised and off to one side, the head level
 * with only a slight tilt toward the look, the brows lifted a little, the mouth at
 * rest but for a faint corner. (Negative eyeY raises the eyes.)
 */
export const STEADY_THINKING_POSE: Readonly<ThinkingMotionPose> = {
  angleX: 0,
  angleY: 0,
  angleZ: 0.03,
  eyeX: 0.14,
  eyeY: -0.2,
  brow: 0.08,
  mouthCY: 0,
  mouthCAng: 0.02,
  mouthScale: 0,
}

/** One thinking pose (STEADY_THINKING_POSE), taken shortly after she starts thinking and held until she stops. */
export class SteadyThinkingPicker implements ThinkingPicker {
  start(): number {
    return 0.25
  }

  shift(): ThinkingShift {
    return { checkIn: false, pose: { ...STEADY_THINKING_POSE } }
  }

  holdSeconds(): number {
    return Number.POSITIVE_INFINITY
  }
}
