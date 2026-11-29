import type { PerformanceCue, PerformanceDirective, SpeechPhrase } from '@myriad-you/figure-player/contract'
import type { PoseOccupancy } from './anime25drig/poseGate'
import type { IdleMood, RandomActionName } from './anime25drig/randomAction'
import type { ThinkingMotionPose } from './anime25drig/thinkingMotion'
import type { FigureChannel } from './channel'
import type { TouchObservation } from './interaction/touchGesture'
import type { PresentedTouchReaction, TouchReaction } from './interaction/touchReaction'
import type { RigBearing } from './motion/bearing'
import type { BehaviorPlan, BehaviorQuality, BehaviorSnapshot } from './motion/behavior'
import type { RigMotionCoordinator } from './motion/coordinator'
import type { MusicMode, MusicMotionSignal } from './singing/musicSignal'
import type { SpeechProsodyPlan } from './speech/prosody'

/**
 * Direction: what she does and when. The mechanism (the player, the runtime and its sources, the music source)
 * carries out a performance once it is decided and asks this for every decision; it imports none of what answers.
 * Each factory is called once by the part that owns what it makes, so every live figure has its own.
 */
export interface FigureDirection extends PlayerDirection, RuntimeDirection, MusicDirection {}

/** What the player's motion composer asks. */
export interface PlayerDirection {
  createPoseArbiter: () => PoseArbiter
  /** `random` is the composer's own source of chance (`Math.random` as the player is built), shared with its blinks. */
  createIdlePicker: (random: () => number) => IdlePicker
  createGrooveChoreographer: () => GrooveChoreographer
  /** `random` is the composer's own source of chance, which the glance's movement also draws on. */
  createGlancePicker: (random: () => number) => GlancePicker
  /** `random` is the composer's own source of chance, which the thinking pose also draws on. */
  createThinkingPicker: (random: () => number) => ThinkingPicker
}

/** What the motion runtime and its sources ask. */
export interface RuntimeDirection {
  createCoSpeechDirector: () => CoSpeechDirector
  createTouchSource: (coordinator: RigMotionCoordinator, changed: () => void) => TouchSource
  createListeningSource: (changed: () => void, now: () => number, channel: FigureChannel) => ListeningSource
  createReactionPolicy: () => ReactionPolicy
  standing: StandingPolicy
}

/** What the music source asks. */
export interface MusicDirection {
  createMusicReaction: () => MusicReactionPlanner
}

/** What the pose arbiter knows of the moment. */
export interface PoseSituation {
  speaking: boolean
  singing: boolean
  thinking: boolean
  pointerDriven: boolean
  automation: boolean
  /** 0–1 peak of exclusive sticker faces. */
  sticker: number
}

/**
 * Per frame, how much room each pose source has (PoseOccupancy); channel ownership, behavior extent and the
 * smoothing are the mechanism's (resolvePoseGate, applyBehaviorMotionGate, PoseGateController).
 * The default direction's OWNERSHIP_ONLY_POSE_ARBITER gives every running source its full room.
 */
export interface PoseArbiter {
  occupancy: (deltaSeconds: number, situation: Readonly<PoseSituation>) => Readonly<PoseOccupancy>
}

/** One idle clip to play, from the clip library (RandomActionController). */
export interface IdleActionChoice {
  action: RandomActionName
  durationSeconds: number
  direction: -1 | 1
  intensity: number
  mood: IdleMood | null
  /** Rest after the clip before the next is chosen. */
  restSeconds: number
}

/** Which idle clip she plays next, and when. */
export interface IdlePicker {
  /** The wait before the first clip once idle life starts. */
  firstDelaySeconds: () => number
  /** The wait before a clip once idle life comes back; `displaced` when a live beat had taken the body. */
  resumeDelaySeconds: (displaced: boolean) => number
  choose: (last: RandomActionName | null) => IdleActionChoice
}

/** What a glance is chosen from. */
export interface GlanceMoment {
  /** The turn edge this look answers: she has just started speaking, or just finished; null for an idle look. */
  turn: 'start' | 'end' | null
  speaking: boolean
  /** Where her eyes are aimed now, -1–1 in rig space. */
  gazeX: number
  gazeY: number
}

/** How a look's head and torso go along with the eyes. */
export interface GlanceManner {
  /** Share of the sideways head turn the look would recruit (1: all of it). */
  turnShare: number
  /** Scale on the head's travel time. */
  pace: number
  /** The head rolls and the torso follows; otherwise eyes, turn and nod only. */
  rollAndTorso: boolean
  /** Scale on a new roll. */
  rollScale: number
  /** 0–1: how much the roll walks on from where it is rather than starting afresh. */
  rollWalk: number
  /** How far from upright the roll may go, rig space. */
  rollReach: number
  /** The roll's travel time as a share of the head's. */
  rollPace: number
  /** The next look waits for the roll, and for the torso, to arrive. */
  waitForRoll: boolean
  waitForTorso: boolean
}

/** Where she looks next, and how. */
export interface GlanceChoice {
  /** Where her eyes go, -1–1 in rig space; the head and torso follow as the mechanism moves them. */
  gazeX: number
  gazeY: number
  manner: Readonly<GlanceManner>
}

/**
 * Where and when her idle looks go; how a look travels there (head share, timing of each axis, the glide, the
 * torso) is the mechanism's (AmbientMotionController).
 */
export interface GlancePicker {
  /** The wait before the first look once looks start. */
  firstDelaySeconds: () => number
  /** The wait before a look once looks come back after being off. */
  resumeDelaySeconds: () => number
  /** How soon the look that answers her starting (`speaking`) or finishing a line comes, at the latest. */
  turnDelaySeconds: (speaking: boolean) => number
  /** The wait before the next look when frames came too late for the looks scheduled. */
  lateDelaySeconds: () => number
  choose: (moment: Readonly<GlanceMoment>) => GlanceChoice
  /** How long the look is held once it has arrived. */
  holdSeconds: (moment: Readonly<GlanceMoment>, choice: Readonly<GlanceChoice>) => number
}

/** One shift of a thinking pose: where it goes. */
export interface ThinkingShift {
  /** She looks back at them for a moment, instead of to another thought point. */
  checkIn: boolean
  /** The pose to ease into (offsets the composer adds to her pose; ThinkingMotionPose). */
  pose: ThinkingMotionPose
}

/** When her thinking pose shifts and to what; the easing is the mechanism's (ThinkingMotionController). */
export interface ThinkingPicker {
  /** Thinking starts at `nowSeconds`: the wait before the first shift. */
  start: (nowSeconds: number) => number
  /**
   * A shift at `nowSeconds`, from the pose shown now; `baseGaze` is where her eyes are aimed
   * without thinking, which a pose cancels to look straight at them.
   */
  shift: (nowSeconds: number, current: Readonly<ThinkingMotionPose>, baseGaze: Readonly<{ gazeX: number, gazeY: number }>) => ThinkingShift
  /** How long the shift is held once it has arrived (a check-in: once her eyes have). */
  holdSeconds: (shift: Readonly<ThinkingShift>) => number
}

/** The shape of a stretch of groove: how much roll, yaw and torso, leaning which way, and how often she nods. */
export interface GrooveMotif {
  roll: number
  yaw: number
  torso: number
  offset: number
  nods: number
}

/** What a nod is planned from. */
export interface GrooveNodMoment {
  nowSeconds: number
  bpm: number
  /** Beats since the track began, at this moment. */
  position: number
  confidence: number
  onset: boolean
  pulse: number
  quality?: Readonly<BehaviorQuality>
}

export interface GrooveNod {
  depth: number
  leadSeconds: number
  recoverySeconds: number
}

/** The choreography of song: which motif when, and which beats she nods on. */
export interface GrooveChoreographer {
  /** A new track; the same track gives the same choreography. */
  setTrack: (trackId: string | null) => void
  /** The motif to move to now, or null to keep the current one. */
  motif: (nowSeconds: number, bpm: number, phraseChanged: boolean) => GrooveMotif | null
  nod: (moment: Readonly<GrooveNodMoment>) => GrooveNod | null
}

/** What a speaking figure's text and timing are so far. */
export interface SpokenText {
  utteranceId: string
  text: string
  locale?: string
  startedAtMs: number
  /** More text can still arrive. */
  streaming: boolean
}

/** The gestures and accents of speech: what is predicted from text, refined by the server's phrases, and played. */
export interface CoSpeechDirector {
  /** Accents predicted from the text, keeping those `previous` already published. */
  predict: (spoken: Readonly<SpokenText>, previous: SpeechProsodyPlan | null, nowMs: number) => SpeechProsodyPlan
  /** A reply's directive arrived for the message `messageKey`: its phrases and the plan its cues were compiled to. */
  direct: (messageKey: string, phrases: readonly SpeechPhrase[] | undefined, plan: BehaviorPlan | null, active: readonly BehaviorSnapshot[]) => void
  /** The page dropped the message `messageKey`. */
  cancel: (messageKey: string) => void
  /** Speech stopped altogether (the runtime was let go). */
  reset: () => void
  /**
   * `base` as she delivers it for the message `messageKey` (null: no message), with how many of the server's
   * phrases it was refined by, for the trace.
   */
  refine: (
    base: SpeechProsodyPlan,
    text: string,
    messageKey: string | null,
    previous: SpeechProsodyPlan | null,
    active: readonly BehaviorSnapshot[],
    nowMs: number,
  ) => { prosody: SpeechProsodyPlan, phrases: number }
  /** The text whose beats are still to come; '' when none is. */
  upcomingText: (base: SpeechProsodyPlan, text: string, active: readonly BehaviorSnapshot[], nowMs: number) => string
  /** The behaviors that play `prosody`'s accents `window.start` to `window.end`. */
  behaviorPlan: (prosody: SpeechProsodyPlan, window: { start: number; end: number }) => BehaviorPlan
}

/**
 * A finger on her, as the runtime and the page's touch wiring drive it: contacts come in through `update`, what
 * was drawn through `notePresented`, the server's appraisal through `refine`; a completed contact may carry her
 * attitude into the line she says next (`expectSpeech`, `accompanySpeech`, `speechContinuation`).
 */
export interface TouchSource {
  /** The plan for the contact now, if any. */
  current: () => BehaviorPlan | null
  /** A contact from the gesture tracker, for the page's pointer `owner`. */
  update: (owner: string, touch: TouchObservation, nowMs: number) => void
  /** What the frame just drawn showed of the reaction (Anime25DPlayer.getPresentedTouch). */
  notePresented: (owner: string, receipt: PresentedTouchReaction | null, nowMs: number) => void
  /** The server's appraisal of the contact at `revision`. */
  refine: (owner: string, revision: number, reaction: TouchReaction, nowMs: number) => void
  /** Changes whenever what the contact means changes, so an appraisal is asked for once per meaning. */
  version: () => number
  /** The reaction shown for contact `contactId`, or null. */
  displayedReaction: (owner: string, contactId: number) => TouchReaction | null
  /** A completed contact was reported; a line may follow it. */
  expectSpeech: (owner: string, reaction: TouchReaction | null, nowMs: number) => void
  cancelExpectedSpeech: (owner: string) => void
  /** The line `messageId` follows the completed contact. */
  accompanySpeech: (messageId: string, nowMs: number) => void
  /** Whether a later refinement of that line may play over the attitude carried into it. */
  acceptsSpeechRefinement: (messageId: string, directive: PerformanceDirective, nowMs: number) => boolean
  /** The attitude carried into a line while `playing` says that line is playing. */
  speechContinuation: (nowMs: number, playing: (messageId: string) => boolean) => BehaviorPlan | null
  setAffect: (mood: number, arousal: number, nowMs: number) => void
  release: (owner?: string, preserveEncounter?: boolean) => void
}

/** Her attention while they type to her. */
export interface ListeningSource {
  start: () => void
  stop: () => void
  current: (nowMs: number) => BehaviorPlan | null
}

/** What the policy did with one cue, written to the trace as `performance_decision`. */
export interface ReactionDecision {
  intent: PerformanceCue['intent']
  /** The policy's own word for what it did; the mechanism only passes it to the trace. */
  reason: string
  atMs: number
}

export interface ReactionSelection {
  directive: PerformanceDirective
  decisions: readonly ReactionDecision[]
}

/** Which of a directive's cues she plays, and when, given what she is already doing. */
export interface ReactionPolicy {
  select: (
    directive: PerformanceDirective,
    active: readonly BehaviorSnapshot[],
    nowMs: number,
    scope?: string,
    generation?: number,
  ) => ReactionSelection
}

/** How she takes part in the music: settles, listens, sings or hums. */
export interface MusicReactionPlanner {
  reset: (trackId: string) => void
  sample: (signal: Readonly<MusicMotionSignal>, nowMs: number, paused: boolean, hasLyrics: boolean) => MusicMode
}

/** How she stands when nothing is directed. */
export interface StandingPolicy {
  bearing: (mood: number, arousal: number) => RigBearing
}
