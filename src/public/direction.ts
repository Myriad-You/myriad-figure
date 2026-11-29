// `./direction`: what a direction is written against, and the figure's own plain one. A direction decides what she
// does and when (FigureDirection); the player, the runtime and the music source take one as their last argument and
// use DEFAULT_DIRECTION when none is given. scripts/boundaries.mjs keeps this file to the mechanism.

export type { ThinkingMotionPose } from '../anime25drig/thinkingMotion'
export { DEFAULT_DIRECTION } from '../defaultDirection/index'
export { OWNERSHIP_ONLY_POSE_ARBITER } from '../defaultDirection/poseArbiter'
export type { CoSpeechDirector, FigureDirection, GlanceChoice, GlanceManner, GlanceMoment, GlancePicker, GrooveChoreographer, GrooveMotif, GrooveNod, GrooveNodMoment, IdleActionChoice, IdlePicker, ListeningSource, MusicDirection, MusicReactionPlanner, PlayerDirection, PoseArbiter, PoseSituation, ReactionDecision, ReactionPolicy, ReactionSelection, RuntimeDirection, SpokenText, StandingPolicy, ThinkingPicker, ThinkingShift, TouchSource } from '../figureDirection'
