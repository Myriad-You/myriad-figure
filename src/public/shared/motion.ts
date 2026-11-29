// What `./motion` holds whatever direction the figure is built with: the mechanism's names, which take none.
// src/public/motion.ts is this and the names it wires to DEFAULT_DIRECTION.

export { applyMotionFrame, createMotionApplyState } from '../../motion/applyFrame'
export type { RigBearing } from '../../motion/bearing'
export type { BehaviorPlan } from '../../motion/behavior'
export { RigMotionCoordinator } from '../../motion/coordinator'
export type { MusicMotionAudio, MusicMotionClock, MusicMotionVisibility } from '../../motion/musicSource'
export type { MotionChannelPolicy } from '../../motion/policy'
export { captureRigStateSummary } from '../../motion/rigStateSummary'
export type { LiveFaceConsumer } from '../../motion/runtime'
export type { ResolvedScore } from '../../motion/scoreTimeline'
