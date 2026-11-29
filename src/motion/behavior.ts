import type { PerformanceCue, RigBehaviorFunction, RigBehaviorPhase } from '@myriad-you/figure-player/contract'
import type { TouchReaction } from '../interaction/touchReaction'
import type { MusicMode } from '../singing/musicSignal'
import type { SpeechGesture } from '../speech/phraseGestures'
import type { BehaviorResource } from './behaviorResources'
import type { MotionChannel, MotionSourceId } from './channels'

export type BehaviorKind =
  'oneShot' | 'state' | 'rhythmic' | 'tracking' | 'secondary'

export type BehaviorFunction = RigBehaviorFunction
export type BehaviorPhase = RigBehaviorPhase

export interface TimePeg {
  id: string
  atMs: number
  revision: number
  confidence?: number
}

export interface BehaviorTiming {
  start: string
  ready: string
  strokeStart: string
  strokePeak: string
  strokeEnd: string
  relax: string | null
  end: string | null
}

export interface BehaviorQuality {
  extent: number
  tempo: number
  power: number
  fluidity: number
  directness: number
  rebound: number
  asymmetry: number
  density: number
}

type FormParameters = Readonly<Record<string, string | number | boolean>>

/**
 * What a behavior is, as the realizer reads it: a directed cue, a co-speech presence, accent or gesture, a way of
 * taking part in music, or a touch reaction. A form of another family, or an id its family does not have, is
 * realized as nothing (realizeAnime25DBehaviorPlan reports it rejected).
 */
export type BehaviorForm =
  | { family: 'performance-cue'; id: PerformanceCue['intent']; parameters?: FormParameters }
  | { family: 'co-speech'; id: 'presence' | 'accent' | 'none' | SpeechGesture; parameters?: FormParameters }
  | { family: 'music'; id: MusicMode; parameters?: FormParameters }
  | { family: 'touch'; id: TouchReaction; parameters?: FormParameters }

export interface ScheduledBehavior {
  id: string
  function: BehaviorFunction
  kind: BehaviorKind
  source: MotionSourceId
  resources: readonly BehaviorResource[]
  channels: readonly MotionChannel[]
  timing: BehaviorTiming
  anticipation?: string
  form: BehaviorForm
  intensity: number
  quality?: Partial<BehaviorQuality>
  confidence?: number
}

export interface BehaviorPlan {
  id: string
  originMs: number
  metadata?: Readonly<Record<string, string | number | boolean>>
  pegs: readonly TimePeg[]
  behaviors: readonly ScheduledBehavior[]
}

export interface BehaviorRealizerReport {
  behaviorId: string
  result: 'accepted' | 'rejected'
  atMs: number
  reason?: 'unsupported-form' | 'invalid-timing' | 'superseded'
}

export interface BehaviorSnapshot {
  id: string
  function: BehaviorFunction
  kind: BehaviorKind
  source: MotionSourceId
  resources: readonly BehaviorResource[]
  channels: readonly MotionChannel[]
  form: BehaviorForm
  phase: BehaviorPhase
  startedAtMs: number
  readyAtMs: number
  strokeStartAtMs: number
  strokePeakAtMs: number
  strokeEndAtMs: number
  relaxAtMs: number | null
  endsAtMs: number | null
  remainingMs: number | null
  anticipatedAtMs?: number
  anticipationConfidence?: number
}

export type BehaviorFeedbackType =
  'scheduled' | 'phase' | 'retimed' | 'interrupted' | 'accepted' | 'rejected'

export interface BehaviorFeedback {
  type: BehaviorFeedbackType
  behaviorId: string
  atMs: number
  phase: BehaviorPhase
  from?: BehaviorPhase
  pegId?: string
  reason?: BehaviorRealizerReport['reason']
}
