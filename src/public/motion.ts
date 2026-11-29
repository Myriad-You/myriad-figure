// `./motion`: the coordinator, the runtime and the music source (with DEFAULT_DIRECTION unless given another), the
// touch source, and how a frame reaches a rig.
// scripts/boundaries.mjs keeps this file to the mechanism.

export { createLiveMotionRuntime, createPreviewMotionRuntime, MotionRuntime, MusicMotionSource } from '../defaultDirection/figure'
export { RegionTouchSource as TouchMotionSource } from '../defaultDirection/touch'
export * from './shared/motion'
