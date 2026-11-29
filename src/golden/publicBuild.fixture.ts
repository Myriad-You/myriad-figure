import type { GoldenBuild } from './goldenRun.fixture'
import { Anime25DPlayer, idleSpeechDriverPatch } from '../public/anime25drig'
import { createLiveMotionRuntime, createPreviewMotionRuntime, MusicMotionSource } from '../public/motion'
import { alignTextProsody } from '../public/speech'

/** The figure as a page builds it from the public entries: with DEFAULT_DIRECTION. */
export const PUBLIC_BUILD: GoldenBuild = {
  music: (coordinator, clock, audio, visibility, compile) => new MusicMotionSource(coordinator, clock, audio, visibility, compile),
  live: createLiveMotionRuntime,
  preview: createPreviewMotionRuntime,
  player: (canvas, playback, manifest, trace) => new Anime25DPlayer(canvas, playback, manifest, trace),
  alignTextProsody,
  idleSpeechDriverPatch,
}
