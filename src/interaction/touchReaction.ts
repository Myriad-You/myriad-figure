export const TOUCH_REACTIONS = ['notice', 'accept', 'hesitate', 'withdraw'] as const
export type TouchReaction = (typeof TOUCH_REACTIONS)[number]

/** A sampled response submitted to the renderer, not a requested plan. */
export interface PresentedTouchReaction {
  behaviorId: string
  reaction: TouchReaction
  atMs: number
}
