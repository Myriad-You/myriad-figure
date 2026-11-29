import type { GrooveChoreographer, GrooveMotif, GrooveNod, GrooveNodMoment } from '../figureDirection'

/** A beat counts once the tempo tracker is this sure of it. */
export const LOCKED_BEAT_CONFIDENCE = 0.45
/** Each nod: how deep, how long to reach it, how long to come back. */
export const BEAT_NOD: Readonly<GrooveNod> = { depth: 0.06, leadSeconds: 0.12, recoverySeconds: 0.36 }

/**
 * Song with one motif throughout (the groove's first, FIRST_GROOVE_MOTIF) and one
 * nod on every beat while the beat is locked.
 */
export class BeatNodChoreographer implements GrooveChoreographer {
  private lastBeat = Number.NaN

  setTrack(): void {
    this.lastBeat = Number.NaN
  }

  motif(): GrooveMotif | null {
    return null
  }

  nod(moment: Readonly<GrooveNodMoment>): GrooveNod | null {
    if (!(moment.confidence >= LOCKED_BEAT_CONFIDENCE) || !(moment.bpm > 0) || !Number.isFinite(moment.position)) {
      this.lastBeat = Number.NaN
      return null
    }
    const beat = Math.floor(moment.position)
    if (beat === this.lastBeat) return null
    const first = Number.isNaN(this.lastBeat)
    this.lastBeat = beat
    // The beat it locks on mid-way is not nodded to; the next one is.
    return first ? null : BEAT_NOD
  }
}
