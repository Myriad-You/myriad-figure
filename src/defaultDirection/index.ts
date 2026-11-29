import type { FigureDirection, MusicReactionPlanner, ReactionPolicy } from '../figureDirection'
import { AudioAccentDirector } from './coSpeech'
import { PeriodicGlancePicker } from './glance'
import { BeatNodChoreographer } from './groove'
import { RotatingIdlePicker } from './idle'
import { HoldWhileTyping } from './listening'
import { OWNERSHIP_ONLY_POSE_ARBITER } from './poseArbiter'
import { NEUTRAL_STANDING } from './standing'
import { SteadyThinkingPicker } from './thinking'
import { RegionTouchSource } from './touch'

/** Every cue as the directive gives it, at the time it gives. */
export const AS_DIRECTED: ReactionPolicy = {
  select: directive => ({
    directive,
    decisions: directive.plan.cues.map(cue => ({ intent: cue.intent, reason: 'as-directed', atMs: cue.atMs })),
  }),
}

/** Music: still while it is paused, singing while a lyric line is on, otherwise listening. */
export const LYRIC_MUSIC_REACTION: MusicReactionPlanner = {
  reset: () => {},
  sample: (signal, _nowMs, paused, hasLyrics) => (paused ? 'settle' : hasLyrics && signal.phrase ? 'sing' : 'listen'),
}

/**
 * The figure's own plain direction, used when no other is given: every decision made
 * by a fixed, simple rule. Each piece says its rule.
 */
export const DEFAULT_DIRECTION: FigureDirection = {
  createPoseArbiter: () => OWNERSHIP_ONLY_POSE_ARBITER,
  createIdlePicker: () => new RotatingIdlePicker(),
  createGrooveChoreographer: () => new BeatNodChoreographer(),
  createGlancePicker: () => new PeriodicGlancePicker(),
  createThinkingPicker: () => new SteadyThinkingPicker(),
  createCoSpeechDirector: () => new AudioAccentDirector(),
  createTouchSource: (coordinator, changed) => new RegionTouchSource(coordinator, changed),
  createListeningSource: (changed, now, channel) => new HoldWhileTyping(changed, now, channel),
  createReactionPolicy: () => AS_DIRECTED,
  createMusicReaction: () => LYRIC_MUSIC_REACTION,
  standing: NEUTRAL_STANDING,
}
