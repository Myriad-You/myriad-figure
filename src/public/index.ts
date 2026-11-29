// `@myriad/figure`: the channel a page sends one figure what to do on, the figure's errors and the trace it writes.
// scripts/boundaries.mjs keeps this file to the mechanism.

export { FigureChannel } from '../channel'
export type { FigureErrorCode, FigureErrorParams } from '../errors'
export { FIGURE_ERROR_TEXT, FigureError, isFigureErrorCode } from '../errors'
export type { FigureFrameSample, FigureTrace, FigureTraceDrop } from '../trace'
export { NO_TRACE } from '../trace'
