// `./events`: the performance and state events a page dispatches on the channel, and their checks.
// scripts/boundaries.mjs keeps this file to the mechanism.

export { dispatchMeropeListening, dispatchMeropePerformance, dispatchMeropeState, MEROPE_STATE_EVENT, resolveLoadedMeropeAffect } from '../events/performanceEvents'
export type { MeropePerformanceEventDetail, MeropeStateEventDetail } from '@myriad-you/figure-player/contract'
export { meropePerformanceEventDetail, meropeStateEventDetail, sanitizePerformanceDirective } from '@myriad-you/figure-player/contract'
