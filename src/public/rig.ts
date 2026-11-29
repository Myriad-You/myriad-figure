// `./rig`: the rig vocabulary and checks (from @myriad-you/figure-player), the types rig tools take and give, and
// stand-ins for the tools, which this package does not have: they fail with `rigToolsAbsent`.
// scripts/boundaries.mjs keeps this file to the mechanism.

export { diagnoseRig, prepareRigPsdImport } from '../defaultDirection/absentRigTools'
export type { RigMotionPort } from '../motion/motionPort'
export type { ArmVariantSource, DetectedSkeleton, PreparedRigPsdImport, RigPsdImportOptions } from '../rigShapes'
export type { SpeechArticulation, SpeechViseme } from '../speech/articulation'
export { attachTurnKeyforms } from '../turnKeyformsBeside'
export { sameLiveFaceRuntime } from '@myriad-you/figure-player'
export type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
export type { AuthoredExpressionKind } from '@myriad-you/figure-player/contract'
export { AUTHORED_EXPRESSION_KINDS } from '@myriad-you/figure-player/contract'
export { isLiveMeropeManifest, isRigManifest } from '@myriad-you/figure-player/contract'
export { isDocumentTurnKeyforms } from '@myriad-you/figure-player/contract'
export type { MeropeRigImportSource } from '@myriad-you/figure-player/contract'
export type { ArmVariantGesture } from '@myriad-you/figure-player/internals'
export { ARM_VARIANT_GESTURES } from '@myriad-you/figure-player/internals'
