import type { ListeningSource } from '../figureDirection'
import type { BehaviorPlan } from '../motion/behavior'
import { FigureChannel } from '../channel'
import { MEROPE_LISTENING_EVENT } from '../events/performanceEvents'
import { compilePerformanceBehaviorPlan } from '../motion/performanceBehaviorPlan'

/** A pause in typing this long ends the hold. */
export const TYPING_PAUSE_MS = 2500

interface Hold {
  plan: BehaviorPlan
  /** When the hold ends unless they type again before then. */
  endsAtMs: number
}

/**
 * One hold while they type: the first character starts it (a single soft `listen`
 * cue), every character after pushes its end out to TYPING_PAUSE_MS later, and a
 * pause that long ends it. One check is pending at a time, at the end as it
 * stood when the check was set; a check that finds the end moved sets the next.
 */
export class HoldWhileTyping implements ListeningSource {
  private hold: Hold | null = null
  private holds = 0
  private check: ReturnType<typeof setTimeout> | null = null
  private attached = false

  constructor(
    private readonly changed: () => void,
    private readonly now: () => number,
    private readonly channel: FigureChannel = new FigureChannel(),
  ) {}

  start(): void {
    if (this.attached) return
    this.attached = true
    this.channel.addEventListener(MEROPE_LISTENING_EVENT, this.typed)
  }

  stop(): void {
    this.attached = false
    this.channel.removeEventListener(MEROPE_LISTENING_EVENT, this.typed)
    if (this.check) clearTimeout(this.check)
    this.check = null
    this.hold = null
  }

  current(nowMs: number): BehaviorPlan | null {
    return this.hold && nowMs < this.hold.endsAtMs ? this.hold.plan : null
  }

  private readonly typed = (): void => {
    const nowMs = this.now()
    if (this.hold && nowMs < this.hold.endsAtMs) {
      this.hold.endsAtMs = nowMs + TYPING_PAUSE_MS
      return
    }
    this.holds += 1
    this.hold = { plan: holdPlan(nowMs, this.holds), endsAtMs: nowMs + TYPING_PAUSE_MS }
    this.changed()
    this.checkAt(this.hold.endsAtMs)
  }

  private checkAt(atMs: number): void {
    if (this.check) clearTimeout(this.check)
    this.check = setTimeout(() => {
      this.check = null
      const hold = this.hold
      if (!hold) return
      if (this.now() < hold.endsAtMs) {
        this.checkAt(hold.endsAtMs)
        return
      }
      this.hold = null
      this.changed()
    }, Math.max(0, atMs - this.now()))
  }
}

function holdPlan(nowMs: number, n: number): BehaviorPlan {
  return compilePerformanceBehaviorPlan(
    {
      phase: 'reaction',
      moodRevision: 0,
      motionStyle: 'even',
      plan: { cues: [{ intent: 'listen', atMs: 0, intensity: 0.5, tempo: 1.1, fadeInMs: 150, fadeOutMs: 800, interrupt: 'if-lower' }] },
    },
    nowMs,
    `hold-while-typing:${n}`,
  )
}
