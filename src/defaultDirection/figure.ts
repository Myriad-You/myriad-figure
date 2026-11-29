import type { Anime25DPlaybackDocument } from '@myriad-you/figure-player'
import type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
import type { CoSpeechDirector, MusicDirection, PlayerDirection, RuntimeDirection } from '../figureDirection'
import type { BehaviorSnapshot } from '../motion/behavior'
import type { SpeechIntent } from '../motion/intents'
import type { MusicMotionAudio, MusicMotionClock, MusicMotionVisibility } from '../motion/musicSource'
import type { SpeechLifecycleScheduler } from '../motion/speechLifecycle'
import type { compileSingingTimeline } from '../singing/singingTimeline'
import type { FigureTrace } from '../trace'
import { Anime25DPlayer as PlayerMechanism } from '../anime25drig/player'
import { FigureChannel } from '../channel'
import { RigMotionCoordinator } from '../motion/coordinator'
import { MusicMotionSource as MusicMechanism } from '../motion/musicSource'
import { MotionRuntime as RuntimeMechanism } from '../motion/runtime'
import { SpeechMotionSource as SpeechMechanism } from '../motion/speechSource'
import { NO_TRACE } from '../trace'
import { DEFAULT_DIRECTION } from './index'

// The mechanism's parts a page builds, each taking the direction as its last argument, DEFAULT_DIRECTION when none
// is given. The public entries export these.

/** The stage (Anime25DStage from @myriad-you/figure-player) driven by her performance: speech, song, directed poses, behaviors and touch. */
export class Anime25DPlayer extends PlayerMechanism {
  constructor(
    canvas: HTMLCanvasElement,
    playback: Anime25DPlaybackDocument,
    rigManifest?: MeropeRigManifest,
    trace: FigureTrace = NO_TRACE,
    direction: PlayerDirection = DEFAULT_DIRECTION,
  ) {
    super(canvas, playback, rigManifest, trace, direction)
  }
}

export class MotionRuntime extends RuntimeMechanism {
  constructor(
    coordinator: RigMotionCoordinator,
    musicSource: MusicMechanism | null = null,
    /** Where the page sends this figure performances, speech and her state. */
    channel: FigureChannel = new FigureChannel(),
    direction: RuntimeDirection = DEFAULT_DIRECTION,
  ) {
    super(coordinator, musicSource, channel, direction)
  }
}

export function createLiveMotionRuntime(
  coordinator: RigMotionCoordinator,
  musicSource: MusicMechanism | null,
  channel: FigureChannel,
  direction: RuntimeDirection = DEFAULT_DIRECTION,
): MotionRuntime {
  return new MotionRuntime(coordinator, musicSource, channel, direction)
}

/** Its own coordinator, so a preview never takes the live figure's channels; it hears the channel it is given. */
export function createPreviewMotionRuntime(channel?: FigureChannel, direction: RuntimeDirection = DEFAULT_DIRECTION): MotionRuntime {
  return new MotionRuntime(new RigMotionCoordinator(channel?.trace), null, channel, direction)
}

export class MusicMotionSource extends MusicMechanism {
  constructor(
    coordinator: RigMotionCoordinator,
    clock: MusicMotionClock,
    audio: MusicMotionAudio,
    visibility: MusicMotionVisibility,
    compileTimeline?: typeof compileSingingTimeline,
    direction: MusicDirection = DEFAULT_DIRECTION,
  ) {
    super(coordinator, clock, audio, visibility, direction, compileTimeline)
  }
}

export class SpeechMotionSource extends SpeechMechanism {
  constructor(
    coordinator: RigMotionCoordinator,
    onChange: (intent: SpeechIntent) => void,
    activeBehaviors?: () => readonly BehaviorSnapshot[],
    scheduler?: SpeechLifecycleScheduler,
    channel?: FigureChannel,
    director: CoSpeechDirector = DEFAULT_DIRECTION.createCoSpeechDirector(),
  ) {
    super(coordinator, director, onChange, activeBehaviors, scheduler, channel)
  }
}
