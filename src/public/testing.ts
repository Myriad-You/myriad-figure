// `./testing`: parts for tests that drive the figure from outside; the speech source here uses DEFAULT_DIRECTION.
// Rig-tool stand-ins fail with `rigToolsAbsent`. Not for production pages; anything here may change with the tests.
// scripts/boundaries.mjs keeps this file to the mechanism.

export type { Anime25DRigPsdOptions } from '../defaultDirection/absentRigTools'
export { analyzeAnime25DMouthProfile, buildAnime25DPlayback, prepareAnime25DRigPsd, syntheticSeeThroughPsd } from '../defaultDirection/absentRigTools'
export { SpeechMotionSource } from '../defaultDirection/figure'
export { turnKeyformsFor } from '../turnKeyformsBeside'
export * from './shared/testing'
