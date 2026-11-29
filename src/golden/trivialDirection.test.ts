import type { FigureDirection, IdleActionChoice, TouchSource } from '../public/direction'
import type { BehaviorPlan } from '../public/motion'
import type { GoldenBuild } from './goldenRun.fixture'
import assert from 'node:assert/strict'
import test from 'node:test'
import { Anime25DPlayer } from '../public/anime25drig'
import { NO_TRACE } from '../public/index'
import { MotionRuntime, MusicMotionSource, RigMotionCoordinator } from '../public/motion'
import { fixtureManifest } from '../testing/manifests.fixture'
import { runGoldenScenario } from './goldenRun.fixture'
import { PUBLIC_BUILD } from './publicBuild.fixture'
import { GOLDEN_SCENARIOS } from './scenarios.fixture'

// The mechanism, built from the public entries with a direction written against FigureDirection's types alone,
// plays every golden scenario: nothing throws and nothing it gives the GPU is not a number.

const IDLE: readonly IdleActionChoice['action'][] = ['postureShift', 'headDrift', 'softBlink', 'smile']

class StillTouch implements TouchSource {
  current = () => null
  update = () => {}
  notePresented = () => {}
  refine = () => {}
  version = () => 0
  displayedReaction = () => null
  expectSpeech = () => {}
  cancelExpectedSpeech = () => {}
  accompanySpeech = () => {}
  acceptsSpeechRefinement = () => true
  speechContinuation = () => null
  setAffect = () => {}
  release = () => {}
}

const TRIVIAL: FigureDirection = {
  createPoseArbiter: () => ({
    occupancy: (_dt, situation) => ({
      glance: situation.automation ? 1 : 0,
      random: situation.automation && !situation.pointerDriven ? 1 : 0,
      coSpeech: situation.speaking ? 1 : 0,
      groove: situation.singing ? 1 : 0,
      thinking: situation.thinking ? 1 : 0,
      speechMouth: situation.speaking ? 1 : 0,
      grooveMouth: situation.singing && !situation.speaking ? 1 : 0,
    }),
  }),
  createIdlePicker: () => {
    let next = 0
    return {
      firstDelaySeconds: () => 1.5,
      resumeDelaySeconds: displaced => (displaced ? 1.2 : 0.3),
      choose: () => ({ action: IDLE[next++ % IDLE.length]!, durationSeconds: 3, direction: 1, intensity: 1, mood: null, restSeconds: 5 }),
    }
  },
  createGrooveChoreographer: () => ({ setTrack: () => {}, motif: () => null, nod: () => null }),
  createGlancePicker: () => ({
    firstDelaySeconds: () => 1,
    resumeDelaySeconds: () => 0.5,
    turnDelaySeconds: () => 0.1,
    lateDelaySeconds: () => 1,
    choose: moment => ({ gazeX: moment.gazeX > 0 ? -0.3 : 0.3, gazeY: 0, manner: { turnShare: 1, pace: 1, rollAndTorso: true, rollScale: 1, rollWalk: 0, rollReach: 1, rollPace: 1, waitForRoll: true, waitForTorso: true } }),
    holdSeconds: () => 2,
  }),
  createThinkingPicker: () => ({
    start: () => 0.2,
    shift: () => ({ checkIn: false, pose: { angleX: -0.05, angleY: 0.02, angleZ: -0.05, eyeX: -0.2, eyeY: 0, brow: 0, mouthCY: 0, mouthCAng: 0, mouthScale: 0 } }),
    holdSeconds: () => 3,
  }),
  createCoSpeechDirector: () => ({
    predict: spoken => ({ utteranceId: spoken.utteranceId, startedAtMs: spoken.startedAtMs, durationMs: 0, accents: [] }),
    direct: () => {},
    cancel: () => {},
    reset: () => {},
    refine: base => ({ prosody: base, phrases: 0 }),
    upcomingText: () => '',
    behaviorPlan: (prosody): BehaviorPlan => ({ id: `speech:${prosody.utteranceId}`, originMs: prosody.startedAtMs, pegs: [], behaviors: [] }),
  }),
  createTouchSource: () => new StillTouch(),
  createListeningSource: () => ({ start: () => {}, stop: () => {}, current: () => null }),
  createReactionPolicy: () => ({
    select: directive => ({ directive, decisions: directive.plan.cues.map(cue => ({ intent: cue.intent, reason: 'as-directed', atMs: cue.atMs })) }),
  }),
  createMusicReaction: () => ({
    reset: () => {},
    sample: (signal, _nowMs, paused, hasLyrics) => (paused ? 'settle' : hasLyrics && signal.phrase ? 'sing' : 'listen'),
  }),
  standing: { bearing: () => ({ expression: 'steady', posture: 'neutral', motionEnergy: 0.9, attention: 0.4, revision: 0 }) },
}

test('the mechanism with a trivial direction plays every scenario', async () => {
  const build: GoldenBuild = {
    ...PUBLIC_BUILD,
    music: (coordinator, clock, audio, visibility, compile) => new MusicMotionSource(coordinator, clock, audio, visibility, compile, TRIVIAL),
    live: (coordinator, music, channel) => new MotionRuntime(coordinator, music, channel, TRIVIAL),
    preview: channel => new MotionRuntime(new RigMotionCoordinator(channel.trace), null, channel, TRIVIAL),
    player: (canvas, playback, manifest, trace) => new Anime25DPlayer(canvas, playback, manifest, trace ?? NO_TRACE, TRIVIAL),
  }
  const manifest = fixtureManifest('bust')
  for (const scenario of GOLDEN_SCENARIOS) {
    const result = await runGoldenScenario(manifest, scenario, build)
    assert.equal(result.frames > 0, true, scenario.name)
  }
})
