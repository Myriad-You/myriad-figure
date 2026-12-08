import type { Anime25DDriver, Anime25DPlaybackDocument } from '@myriad-you/figure-player'
import type { MeropeActivity, MeropeRigManifest, PerformanceDirective } from '@myriad-you/figure-player/contract'
import type { Anime25DPlayer } from '../anime25drig/player'
import type { PlayerRun } from '../anime25drig/playerHarness.fixture'
import type { RigMotionPort } from '../motion/motionPort'
import type { MusicMotionSource } from '../motion/musicSource'
import type { MotionRuntime } from '../motion/runtime'
import type { FigureTrace } from '../public/index'
import type { TouchObservation } from '../public/interaction'
import type { BehaviorPlan, MusicMotionAudio, MusicMotionClock, MusicMotionVisibility } from '../public/shared/motion'
import type { SpeechProsodyTimeline, TextProsodyInput, TextVisemeCue } from '../public/shared/speech'
import type { MotionAudioFeatures } from '../public/singing'
import { moodBand } from '@myriad-you/figure-player/contract'
import { fakeCanvas, installFakeDom } from '../anime25drig/playerHarness.fixture'
import { dispatchMeropeListening, dispatchMeropePerformance, dispatchMeropeState } from '../public/events'
import { FigureChannel } from '../public/index'
import { TouchAppraisal, TouchEncounter } from '../public/interaction'
import { activityExpressionDriverPatch, realizeAnime25DBehaviorPlan, speechArticulationDriverPatch, speechEnergyDriverPatch } from '../public/shared/anime25drig'
import { applyMotionFrame, captureRigStateSummary, createMotionApplyState, RigMotionCoordinator } from '../public/shared/motion'
import { alignVisemeTimeline, compileTextVisemes, dispatchMeropeSpeech, speechProsodyTimeline, visemeAmount, visemeAt } from '../public/shared/speech'
import { compileSingingTimeline } from '../singing/singingTimeline'

// The figure is driven only through entries, as the site drives it, so a change behind them is measured by the same
// harness; which entries, and so which direction, is the build's (GoldenBuild: PUBLIC_BUILD in publicBuild.fixture.ts
// for the public ones). One module is read from inside the package: the lyric compiler, to compile a scenario's
// lyrics before it runs. The fake DOM and GPU are the test's own, and the manifest is the caller's.

type MusicTrackInput = Parameters<MusicMotionSource['setTrack']>[0]
type TouchReaction = 'notice' | 'accept' | 'hesitate' | 'withdraw'
type MotionApplyState = ReturnType<typeof createMotionApplyState>

/**
 * A golden run: the whole figure as a page drives it, on a clock, timers, `Math.random`, DOM and GPU that are
 * stood in for, so the same scenario gives the same numbers every time. What it records, as hashes over time:
 * the driver the player draws from, every float handed to the GPU, every write the runtime makes to the rig port
 * (what she was directed to do), the trace, and the state summary the page reports to the server.
 *
 * The driver's values and the numbers written to the rig are compared on a grid of 1e-6, so that a machine that
 * rounds the last bits differently (an arm64 and an x64 one do) gives the same hashes. Two limits remain: a number
 * above about 9e9 (2^53 / 1e6, such as an epoch-millisecond timestamp in a rig write) is already coarser than the
 * grid, so the grid does nothing for it and a last-bit difference there still shows; and the GPU stream, hashed on a
 * grid of its own (gpuKey in playerHarness.fixture.ts) because two machines can round a value on the boundary to
 * neighbouring float32s, still parts when such a value lies on that grid's boundary too, about one time in 500. When a scenario fails, the message names the first checkpoint the driver parts at, the
 * fields that differ there (recorded and run, on the grid, and the run's value before rounding) and the rig writes
 * of the second before the first checkpoint the rig writes part at.
 */

/** The frame rate the page's animation loop runs at, and the scenario clock's step. */
export const GOLDEN_FPS = 60
const FRAME_MS = 1000 / GOLDEN_FPS
/** How often a hash is written down along the way. */
const CHECKPOINT_MS = 1000
const EPOCH_MS = 1_800_000_000_000

export interface GoldenHashes {
  /** The player's current driver, every frame. */
  driver: string
  /** Every float the player gave the GPU. */
  gpu: string
  /** Every write the runtime made to the rig, with its arguments. */
  port: string
  /** Every mark, drop and lease expiry on the trace; absent when the scenario writes none. */
  trace?: string
  /** The rig state summary, once a checkpoint. */
  summary: string
}

/** A checkpoint of a run: when, its hashes so far, and the driver there on the grid. */
export interface GoldenCheckpoint {
  atMs: number
  frame: number
  driver: string
  port: string
  values: Record<string, number>
}

export interface GoldenResult {
  scenario: string
  frames: number
  /** The hashes at the end. */
  final: GoldenHashes
  /**
   * The driver and port hashes at each checkpoint, so where two runs part is seen, and the driver there on the
   * grid it is hashed on (`values`), so which fields part is seen.
   */
  trajectory: GoldenCheckpoint[]
  /** For a failure's message, not recorded: at each checkpoint, the driver before rounding and the rig writes since the last. */
  detail: { raw: Record<string, number>; writes: string[] }[]
  /** How often each thing counted happened: the stage's own steps, and what the build's `observe` names. */
  observed: Record<string, number>
}

/** What a scenario's steps act through: the page's side of a live figure. */
export interface GoldenStage {
  readonly channel: FigureChannel
  readonly runtime: MotionRuntime
  readonly player: Anime25DPlayer
  readonly audio: FakeAudio
  readonly music: MusicMotionSource
  nowMs: () => number
  /** As the page sets her mood and activity (useRigMotionLifecycle, Anime25DCharacter.applyDriver). */
  setMood: (mood: number, activity: MeropeActivity, arousal?: number) => void
  /** A mood the server reports, as a state event. */
  stateEvent: (mood: number, arousal: number, revision: number) => void
  /** A reply's performance, as the page delivers it. */
  perform: (directive: PerformanceDirective, messageId: string, source?: 'reply' | 'proactive', text?: string) => void
  /** Text the reply streams, spoken with no audio: the auto mouth. */
  speakText: (messageId: string, utteranceId: string, chunks: readonly string[], chunkGapMs: number) => void
  /** A line spoken with audio as the TTS player does: prosody aligned to the audio, articulation each frame. */
  speakAudio: (messageId: string, utteranceId: string, text: string, durationMs: number, source?: 'reply' | 'proactive') => void
  /** They are typing. */
  typing: (durationMs: number, everyMs: number) => void
  /** A finger on her, sampled as the gesture tracker reports it. */
  touch: (contact: TouchScript) => void
  /** The pointer over the canvas, or gone. */
  pointer: (x: number, y: number, inside: boolean) => void
  /** Driver flags set directly, as a workbench does (`idleSway` off and on). */
  driver: (patch: Parameters<Anime25DPlayer['setTarget']>[0]) => void
  /** The page drops a reply's speech. */
  cancelSpeech: (messageId: string) => void
  /** Another track starts. */
  setTrack: (track: MusicTrackInput) => void
  /** The page lets go of the runtime (it stops listening and clears what it held) and takes it again. */
  release: () => void
  retain: () => void
  /** Schedules `run` `delayMs` from now on the scenario clock. */
  at: (delayMs: number, run: () => void) => void
  /** Proactive speech the server sends after a touch, as the body adapter forwards it. */
  touchSpeech: (messageId: string, text: string, performance?: PerformanceDirective) => void
}

export interface TouchScript {
  region: TouchObservation['region']
  gesture: TouchObservation['gesture']
  durationMs: number
  repeatCount?: number
  /** Movement per frame, in canvas units, for a stroke. */
  move?: { x: number; y: number }
  /** What the server's appraisal says, when it is asked. */
  refine?: TouchReaction
}

export interface GoldenScenario {
  name: string
  durationMs: number
  /** Plays a track from the start, its audio as `audio` gives it. */
  music?: {
    track: MusicTrackInput
    startMs: number
    stopMs: number
    bpm: number
    /** Stretches of the track, in its own seconds, played at this loudness instead. */
    soft?: readonly { from: number; to: number; energy: number }[]
  }
  /** Built as a preview (createPreviewMotionRuntime) instead of the live runtime with music. */
  preview?: boolean
  /** No `crypto.randomUUID`, so lease owners are made from `Math.random` and the clock. */
  withoutRandomUuid?: boolean
  /** Lines `speakAudio` says, their visemes compiled before the run so none resolves mid-run. */
  spoken?: readonly string[]
  start: (stage: GoldenStage) => void
}

/**
 * What a run noticed along the way, for a build to name and count (GoldenBuild.observe): a plan played to the rig,
 * a reply's performance the touch source would not let refine the line after a touch.
 */
export type GoldenEvent = { kind: 'play', plan: BehaviorPlan } | { kind: 'refinementDeclined', messageId: string }

export interface FakeAudio {
  playing: boolean
  startedAtMs: number
  bpm: number
  soft: readonly { from: number; to: number; energy: number }[]
}

/** Runs every scenario on the same manifest and returns its hashes. */
export async function runGoldenScenarios(manifest: MeropeRigManifest, scenarios: readonly GoldenScenario[], build: GoldenBuild): Promise<GoldenResult[]> {
  const results: GoldenResult[] = []
  for (const scenario of scenarios) results.push(await runGoldenScenario(manifest, scenario, build))
  return results
}

/**
 * How a run builds the figure as a page does: the player, the runtime and the music source with a direction, and the
 * two functions of the page's own wiring that come with it (the TTS player's alignTextProsody, and the resting mouth a
 * full driver refresh writes); what the run names and counts along the way, and what each scenario must reach.
 */
export interface GoldenBuild {
  music: (coordinator: RigMotionCoordinator, clock: MusicMotionClock, audio: MusicMotionAudio, visibility: MusicMotionVisibility, compileTimeline: typeof compileSingingTimeline) => MusicMotionSource
  live: (coordinator: RigMotionCoordinator, music: MusicMotionSource, channel: FigureChannel) => MotionRuntime
  preview: (channel: FigureChannel) => MotionRuntime
  player: (canvas: HTMLCanvasElement, playback: Anime25DPlaybackDocument, manifest: MeropeRigManifest, trace: FigureTrace) => Anime25DPlayer
  alignTextProsody: (input: TextProsodyInput, audio: SpeechProsodyTimeline, place?: ((textOffset: number) => number) | null) => SpeechProsodyTimeline
  idleSpeechDriverPatch: (mood: number, speechActive: boolean) => Partial<Anime25DDriver>
  /** Names an event for `observed`, or leaves it uncounted. */
  observe?: (event: GoldenEvent) => string | null
  /** By scenario, what `observed` must hold by the end of the run. */
  requires?: Readonly<Record<string, readonly string[]>>
}

export async function runGoldenScenario(manifest: MeropeRigManifest, scenario: GoldenScenario, build: GoldenBuild): Promise<GoldenResult> {
  const restoreDom = installFakeDom()
  const clock = new FakeClock()
  const restoreClock = clock.install(!scenario.withoutRandomUuid)
  const hashes = { driver: new Fnv(), gpu: new Fnv(), port: new Fnv(true), trace: new Fnv(), summary: new Fnv() }
  const observed: Record<string, number> = {}
  let traced = 0
  const trajectory: GoldenResult['trajectory'] = []
  const detail: GoldenResult['detail'] = []
  const run: PlayerRun = { nonFinite: null, drawn: 0x811C9DC5 }
  const trace: FigureTrace = {
    mark: (span, extra) => { traced += 1; hashes.trace.text(`mark:${span}:${stable(extra ?? {})}`) },
    drop: reason => { traced += 1; hashes.trace.text(`drop:${reason}`) },
    leaseExpiry: count => { traced += 1; hashes.trace.text(`expiry:${count}`) },
    frame: sample => { traced += 1; hashes.trace.text(`frame:${sample.dropped}`) },
  }
  let player: Anime25DPlayer | null = null
  let release: (() => void) | null = null
  let frames = 0
  try {
    const channel = new FigureChannel(trace)
    const coordinator = new RigMotionCoordinator(trace)
    const audio: FakeAudio = { playing: false, startedAtMs: 0, bpm: scenario.music?.bpm ?? 120, soft: scenario.music?.soft ?? [] }
    // What would resolve whenever it does is compiled first, and resolves at once. Chinese text loads its reading
    // dictionary the first time any is compiled; that is done here, so text in the run compiles alike whatever ran
    // before it in the process.
    await compileTextVisemes('你好')
    const visemes = new Map<string, TextVisemeCue[]>()
    for (const line of scenario.spoken ?? []) visemes.set(line, await compileTextVisemes(line))
    const lyrics = scenario.music ? await compileSingingTimeline({ lines: scenario.music.track.lines, songDuration: scenario.music.track.duration }) : []
    const music = build.music(coordinator, clock.musicClock(), fakeMusicAudio(audio, clock),
      { isPageVisible: () => true, onVisibility: () => () => {} }, async input => (input.lines?.length ? lyrics : []))
    const runtime = scenario.preview ? build.preview(channel) : build.live(coordinator, music, channel)
    player = build.player(fakeCanvas(run) as unknown as HTMLCanvasElement, manifest.anime25dPlayback!, manifest, trace)
    await player.loadAtlas(manifest.textures[0].url)
    player.resize(300, 400, 1)
    let retained: (() => void) | null = null
    const stage = buildStage(player, runtime, channel, music, audio, clock, hashes.port, visemes, observed, {
      release: () => { retained?.(); retained = null },
      retain: () => { retained ??= runtime.retain(); observed.retained = (observed.retained ?? 0) + 1 },
    }, build)
    retained = runtime.retain()
    release = () => retained?.()
    stage.setMood(70, 'idle', 48)
    if (scenario.music) {
      const { track, startMs, stopMs } = scenario.music
      clock.at(startMs, () => {
        music.setTrack(track)
        audio.playing = true
        audio.startedAtMs = clock.now
        music.setPlayback(true, false)
      })
      clock.at(stopMs, () => {
        audio.playing = false
        music.setPlayback(false, false)
      })
    }
    scenario.start(stage)
    let nextCheckpoint = CHECKPOINT_MS
    for (let at = FRAME_MS; at <= scenario.durationMs + 1e-6; at += FRAME_MS) {
      clock.advanceTo(at)
      clock.animationFrame()
      // The lyric compiler and the touch appraisal resolve on microtasks.
      await settle()
      run.drawn = 0x811C9DC5
      player.tick(FRAME_MS / 1000)
      frames += 1
      hashes.gpu.number(run.drawn)
      hashes.driver.driver(player.getCurrent())
      if (at >= nextCheckpoint) {
        nextCheckpoint += CHECKPOINT_MS
        hashes.summary.text(stable(captureRigStateSummary(runtime)))
        const current = player.getCurrent()
        trajectory.push({ atMs: Math.round(at), frame: frames, driver: hashes.driver.hex(), port: hashes.port.hex(), values: driverOnGrid(current) })
        detail.push({ raw: driverNumbers(current), writes: hashes.port.drain() })
      }
    }
    if (run.nonFinite) throw new Error(`${scenario.name}: ${run.nonFinite}`)
    for (const required of build.requires?.[scenario.name] ?? []) {
      if (!observed[required]) throw new Error(`${scenario.name}: ${required} never happened`)
    }
    return {
      scenario: scenario.name,
      frames,
      final: { driver: hashes.driver.hex(), gpu: hashes.gpu.hex(), port: hashes.port.hex(), ...(traced ? { trace: hashes.trace.hex() } : {}), summary: hashes.summary.hex() },
      trajectory,
      detail,
      observed: Object.fromEntries(Object.entries(observed).toSorted()),
    }
  } finally {
    release?.()
    player?.dispose()
    clock.drain()
    restoreClock()
    restoreDom()
  }
}

function buildStage(
  player: Anime25DPlayer,
  runtime: MotionRuntime,
  channel: FigureChannel,
  music: MusicMotionSource,
  audio: FakeAudio,
  clock: FakeClock,
  port: Fnv,
  visemes: ReadonlyMap<string, readonly TextVisemeCue[]>,
  observed: Record<string, number>,
  hold: { release: () => void; retain: () => void },
  wiring: Pick<GoldenBuild, 'alignTextProsody' | 'idleSpeechDriverPatch' | 'observe'>,
): GoldenStage {
  const count = (name: string | null | undefined) => { if (name) observed[name] = (observed[name] ?? 0) + 1 }
  let mood = 70
  let activity: MeropeActivity = 'idle'
  let speechActive = false
  let behaviorPlan: BehaviorPlan | null = null
  let bearing: Parameters<RigMotionPort['setBearing']>[0] = null
  const note = (name: string, ...args: unknown[]) => port.text(`${name}:${stable(args, onGrid)}`)
  // As Anime25DCharacter.applyDriver writes her mood into the driver.
  const applyDriver = () => {
    const policy = player.getMotionPolicy()
    const thinking = activity === 'thinking'
    const expressionFree = policy.expression === 'idle' || policy.expression === 'mood'
    if (policy.mouth === 'idle') player.setTarget(wiring.idleSpeechDriverPatch(mood, speechActive))
    player.setTarget({ thinking, autoBlink: true, ...(expressionFree ? activityExpressionDriverPatch(thinking) : {}) })
    if (bearing) player.setBearing(bearing)
  }
  // The rig port as Anime25DCharacter implements it over the player.
  const rig: RigMotionPort = {
    setMotionPolicy: (policy) => { note('policy', policy); player.setMotionPolicy(policy) },
    setBearing: (value) => { note('bearing', value); bearing = value; player.setBearing(value) },
    setScore: (score) => { note('score', score); player.setScore(score, clock.now) },
    setMood: (nextMood, nextActivity) => { note('mood', nextMood, nextActivity); mood = nextMood; activity = nextActivity; applyDriver() },
    setSpeechActive: (active) => { note('speechActive', active); speechActive = active; player.setSpeechActive(active) },
    setAutoSpeech: (active) => {
      note('autoSpeech', active)
      if (!active) player.clearSpeechText()
      player.setTarget({ talking: active, jaw: 0, mouthWide: 0, mouthRound: 0, mouthNarrow: 0, mouthSeal: 0 })
    },
    setSpeechEnergy: (energy) => { note('energy', energy); player.setTarget(speechEnergyDriverPatch(energy)) },
    setSpeechArticulation: (articulation) => { note('articulation', articulation); player.setTarget(speechArticulationDriverPatch(articulation)) },
    setSpeechProsody: (prosody) => { note('prosody', prosody); player.setSpeechProsody(prosody) },
    enqueueSpeechText: (text, locale) => { note('text', text, locale); player.enqueueSpeechText(text, locale) },
    setSinging: (active) => { note('singing', active); player.setSinging(active) },
    setSingingTrack: (trackId) => { note('track', trackId); player.setSingingTrack(trackId) },
    setMusicSignal: (signal) => { note('music', signal); player.setMusicSignal(signal) },
    playBehaviorPlan: (plan) => {
      note('play', plan)
      count(wiring.observe?.({ kind: 'play', plan }))
      const realization = realizeAnime25DBehaviorPlan(plan, clock.now)
      player.setBehaviorMotionUnits(realization.units, clock.now)
      behaviorPlan = plan
      return realization.reports
    },
    stopBehaviorPlan: (planId) => {
      note('stop', planId)
      if (planId && behaviorPlan?.id !== planId) return
      player.clearBehaviorMotionUnits()
      behaviorPlan = null
    },
  }
  const state: MotionApplyState = createMotionApplyState()
  runtime.subscribe((frame) => {
    applyMotionFrame(rig, frame, state, (feedback) => {
      note('realizer', feedback)
      runtime.reportBehaviorRealizer(feedback.planId, feedback.behaviorId, feedback.result, feedback.atMs, feedback.reason)
    })
  })

  // Touch as Anime25DCharacter and createTouchAppraisal wire it, the server's appraisal stood in for.
  const owner = 'golden-owner'
  const source = runtime.touch
  let refinement: TouchScript['refine']
  let contactId = -1
  const encounter = new TouchEncounter((summary) => {
    note('touchComplete', summary)
    source.expectSpeech(owner, summary.displayedReaction, clock.now)
  }, () => clock.now)
  const appraisal = new TouchAppraisal({
    now: () => clock.now,
    request: async () => (refinement ? { reaction: refinement } : null),
    apply: (revision, reaction) => source.refine(owner, revision, reaction, clock.now),
  })
  let touchId = 0
  let tapRepeat = 0
  const observe = (touch: TouchObservation) => {
    source.notePresented(owner, player.getPresentedTouch(), clock.now)
    source.update(owner, touch, clock.now)
    if (source.current() || touch.phase === 'end' || touch.phase === 'cancel') {
      contactId = touch.id
      appraisal.observe(touch, source.version())
      encounter.observe(touch, source.displayedReaction(owner, contactId))
    }
  }

  const stage: GoldenStage = {
    channel,
    runtime,
    player,
    audio,
    music,
    nowMs: () => clock.now,
    setMood: (nextMood, nextActivity, arousal = 48) => runtime.mood.set(nextMood, nextActivity, arousal),
    stateEvent: (nextMood, arousal, revision) => dispatchMeropeState(channel, {
      mood: {
        before: mood, after: nextMood, arousalBefore: 48, arousalAfter: arousal,
        bandBefore: moodBand(mood, 48), bandAfter: moodBand(nextMood, arousal),
        delta: nextMood - mood, cause: 'golden', revision,
      },
      activity: 'idle',
    }),
    perform: (directive, messageId, source = 'reply', text = '') => dispatchMeropePerformance(channel, {
      text, source, messageId, performance: directive, motionIntentId: channel.newIntentId(),
    }),
    speakText: (messageId, utteranceId, chunks, chunkGapMs) => {
      const base = { messageId, utteranceId, source: 'reply' as const }
      dispatchMeropeSpeech(channel, { ...base, phase: 'start' })
      chunks.forEach((text, index) => clock.at(clock.now + chunkGapMs * (index + 1), () =>
        dispatchMeropeSpeech(channel, { ...base, phase: 'chunk', text })))
      clock.at(clock.now + chunkGapMs * (chunks.length + 1), () => dispatchMeropeSpeech(channel, { ...base, phase: 'end' }))
    },
    speakAudio: (messageId, utteranceId, text, durationMs, source = 'reply') => {
      const base = { messageId, utteranceId, source }
      const startedAtMs = clock.now
      // As the TTS player: the text's accents on the audio, then the audio's own emphasis added.
      const cues = visemes.get(text)
      if (!cues) throw new Error(`not in the scenario's spoken lines: ${text}`)
      const spans = alignVisemeTimeline(cues, durationMs / 1000)
      const prosody = wiring.alignTextProsody({ utteranceId, text, startedAtMs }, speechProsodyTimeline(spans, durationMs / 1000))
      dispatchMeropeSpeech(channel, { ...base, phase: 'start' })
      dispatchMeropeSpeech(channel, { ...base, phase: 'chunk', text })
      dispatchMeropeSpeech(channel, { ...base, phase: 'prosody', prosody: { ...prosody, utteranceId, startedAtMs }, text })
      for (let offset = 0; offset < durationMs; offset += FRAME_MS * 2) {
        clock.at(startedAtMs + offset, () => {
          const span = visemeAt(spans, offset / 1000)
          const energy = 0.4 + 0.3 * Math.sin(offset / 90)
          const articulation = { energy, viseme: span?.viseme ?? 'rest', amount: visemeAmount(energy, span?.emphasis ?? false) }
          dispatchMeropeSpeech(channel, { ...base, phase: 'articulation', articulation })
        })
      }
      clock.at(startedAtMs + durationMs, () => dispatchMeropeSpeech(channel, { ...base, phase: 'end' }))
    },
    typing: (durationMs, everyMs) => {
      for (let offset = 0; offset <= durationMs; offset += everyMs) clock.at(clock.now + offset, () => dispatchMeropeListening(channel))
    },
    touch: (contact) => {
      touchId += 1
      const id = touchId
      const repeatCount = contact.repeatCount ?? (contact.gesture === 'tap' ? tapRepeat++ : 0)
      if (contact.gesture !== 'tap') tapRepeat = 0
      refinement = contact.refine
      const startedAt = clock.now
      let x = 0.5
      let y = 0.3
      const sample = (phase: TouchObservation['phase'], durationMs: number): TouchObservation => ({
        id, phase, region: contact.region, durationMs, repeatCount,
        gesture: phase === 'start' ? 'contact' : contact.gesture,
        distance: Math.hypot(x - 0.5, y - 0.3), speed: contact.move ? Math.hypot(contact.move.x, contact.move.y) * GOLDEN_FPS : 0,
        x, y, position: { x: x * 2 - 1, y: y * 2 - 1 },
      })
      observe(sample('start', 0))
      for (let offset = FRAME_MS * 3; offset < contact.durationMs; offset += FRAME_MS * 3) {
        clock.at(startedAt + offset, () => {
          if (contact.move) {
            x += contact.move.x * 3
            y += contact.move.y * 3
          }
          observe(sample('update', offset))
        })
      }
      clock.at(startedAt + contact.durationMs, () => observe(sample('end', contact.durationMs)))
    },
    pointer: (x, y, inside) => player.setMouse(x, y, inside),
    driver: patch => player.setTarget(patch),
    cancelSpeech: (messageId) => {
      dispatchMeropeSpeech(channel, { messageId, source: 'reply', phase: 'cancel' })
      count('cancelledSpeech')
    },
    setTrack: (track) => {
      music.setTrack(track)
      count('trackChange')
    },
    release: hold.release,
    retain: hold.retain,
    at: (delayMs, run) => clock.at(clock.now + delayMs, run),
    touchSpeech: (messageId, text, performance) => {
      // As Anime25DBodyAdapter.intend: the touch source hears that this line follows the touch.
      runtime.touch.accompanySpeech(messageId, clock.now)
      stage.speakAudio(messageId, `${messageId}-line`, text, 2200, 'proactive')
      if (performance && !runtime.touch.acceptsSpeechRefinement(messageId, performance, clock.now)) {
        count(wiring.observe?.({ kind: 'refinementDeclined', messageId }))
      }
      else if (performance) {
        runtime.performance.handle({
          text: runtime.speech.upcomingText({ messageId, source: 'proactive' }),
          source: 'proactive', messageId, motionIntentId: channel.newIntentId(), performance,
        })
      }
    },
  }
  return stage
}

/** Music the page plays: a steady beat at `bpm` with a swell, as the analyser would report it. */
function fakeMusicAudio(audio: FakeAudio, clock: FakeClock): MusicMotionAudio {
  const element = { paused: true, currentTime: 0, ended: false }
  return {
    getCurrentAudio: () => {
      element.paused = !audio.playing
      element.currentTime = audio.playing ? (clock.now - audio.startedAtMs) / 1000 : element.currentTime
      return element
    },
    getMotionAudioFeatures: ({ currentTime }): MotionAudioFeatures => {
      const beat = (currentTime * audio.bpm) / 60
      const phase = beat - Math.floor(beat)
      const swell = 0.5 + 0.5 * Math.sin(currentTime / 3)
      const pulse = Math.max(0, 1 - phase * 5)
      const soft = audio.soft.find(stretch => currentTime >= stretch.from && currentTime < stretch.to)
      if (soft) return { energy: soft.energy, bass: soft.energy * pulse, pulse: pulse * soft.energy, presence: soft.energy }
      return { energy: 0.25 + 0.45 * swell, bass: 0.3 + 0.5 * pulse, pulse, presence: 0.4 + 0.3 * swell }
    },
    connectAudioToAnalyser: () => true,
  }
}

/** A clock, its timers and animation frames, that move only when the run moves them. */
class FakeClock {
  now = 0
  private sequence = 0
  private readonly timers = new Map<number, { at: number; run: () => void }>()
  private readonly frames = new Map<number, (time: number) => void>()

  at(atMs: number, run: () => void): void {
    this.sequence += 1
    this.timers.set(this.sequence, { at: Math.max(this.now, atMs), run })
  }

  advanceTo(atMs: number): void {
    for (;;) {
      let next: [number, { at: number; run: () => void }] | null = null
      for (const entry of this.timers) {
        if (entry[1].at <= atMs && (!next || entry[1].at < next[1].at)) next = entry
      }
      if (!next) break
      this.timers.delete(next[0])
      this.now = next[1].at
      next[1].run()
    }
    this.now = atMs
  }

  animationFrame(): void {
    const due = [...this.frames]
    this.frames.clear()
    for (const [, run] of due) run(this.now)
  }

  drain(): void {
    this.timers.clear()
    this.frames.clear()
  }

  musicClock() {
    return {
      now: () => this.now,
      raf: (run: (time: number) => void) => {
        this.sequence += 1
        this.frames.set(this.sequence, run)
        return this.sequence
      },
      caf: (id: number) => { this.frames.delete(id) },
    }
  }

  /** `uuid`: a `crypto.randomUUID` that counts; otherwise none. */
  install(uuid: boolean): () => void {
    const saved = {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      now: globalThis.performance.now,
      dateNow: Date.now,
      randomUUID: Object.getOwnPropertyDescriptor(globalThis.crypto, 'randomUUID'),
    }
    const set = (name: 'setTimeout' | 'clearTimeout', value: unknown) =>
      Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
    set('setTimeout', (run: () => void, delayMs = 0) => {
      this.at(this.now + Math.max(0, Number(delayMs) || 0), run)
      return this.sequence
    })
    set('clearTimeout', (id: unknown) => { if (typeof id === 'number') this.timers.delete(id) })
    Object.defineProperty(globalThis.performance, 'now', { value: () => this.now, configurable: true, writable: true })
    Date.now = () => EPOCH_MS + Math.floor(this.now)
    let uuids = 0
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: uuid ? () => `00000000-0000-4000-8000-${(uuids += 1).toString(16).padStart(12, '0')}` : undefined,
      configurable: true,
      writable: true,
    })
    return () => {
      set('setTimeout', saved.setTimeout)
      set('clearTimeout', saved.clearTimeout)
      delete (globalThis.performance as { now?: unknown }).now
      if (globalThis.performance.now !== saved.now) Object.defineProperty(globalThis.performance, 'now', { value: saved.now, configurable: true, writable: true })
      Date.now = saved.dateNow
      if (saved.randomUUID) Object.defineProperty(globalThis.crypto, 'randomUUID', saved.randomUUID)
      else delete (globalThis.crypto as { randomUUID?: unknown }).randomUUID
    }
  }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) await Promise.resolve()
}

/** How finely the driver's values, and the numbers written to the rig port, are told apart in their hashes: steps of 1e-6. */
const DRIVER_GRID = 1e6

/** A driver value as the hash takes it: its step on the grid (+0 for −0); a non-finite one as it is. */
function gridStep(value: number): number {
  return Number.isFinite(value) ? Math.round(value * DRIVER_GRID) + 0 : value
}

/** The driver's numeric fields, before rounding. */
function driverNumbers(driver: object): Record<string, number> {
  return Object.fromEntries(Object.entries(driver).filter((entry): entry is [string, number] => typeof entry[1] === 'number'))
}

/** The driver's numeric fields on the grid (a non-finite one as null, as JSON writes it). */
function driverOnGrid(driver: object): Record<string, number> {
  return Object.fromEntries(Object.entries(driverNumbers(driver)).map(([key, value]) => [key, gridStep(value)]))
}

/** FNV-1a over 32-bit words; one made to `keep` also keeps the texts it took since the last `drain()`. */
class Fnv {
  private state = 0x811C9DC5
  private readonly bits = new DataView(new ArrayBuffer(8))
  private taken: string[] = []

  constructor(private readonly keep = false) {}

  /** The texts taken since the last drain. */
  drain(): string[] {
    const taken = this.taken
    this.taken = []
    return taken
  }

  number(value: number): void {
    this.bits.setFloat64(0, value)
    this.word(this.bits.getUint32(0))
    this.word(this.bits.getUint32(4))
  }

  text(value: string): void {
    if (this.keep) this.taken.push(value)
    for (let i = 0; i < value.length; i += 1) this.word(value.charCodeAt(i))
    this.word(0xFFFF_FFFF)
  }

  /**
   * The driver's values on a grid of 1e-6 (and +0 for −0): the player's arithmetic can differ in its last bits from
   * one kind of CPU to another (an arm64 and an x64 machine part there), so the hash takes what she does, not how a
   * machine rounds it.
   */
  driver(driver: object): void {
    for (const [key, value] of Object.entries(driver)) {
      this.text(key)
      if (typeof value === 'number') this.number(gridStep(value))
      else this.text(String(value))
    }
  }

  hex(): string {
    return (this.state >>> 0).toString(16).padStart(8, '0')
  }

  private word(value: number): void {
    this.state = Math.imul(this.state ^ value, 0x01000193) >>> 0
  }
}

/** A number on the driver's grid of 1e-6, as the hashes compare the numbers a machine may round differently. */
function onGrid(value: number): number {
  return Number.isFinite(value) ? Math.round(value * DRIVER_GRID) / DRIVER_GRID + 0 : value
}

/** JSON with sorted keys, numbers as they are (or as `number` gives them). */
function stable(value: unknown, number: (value: number) => number = value => value): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === undefined) return '~'
    if (typeof item === 'number' && !Number.isFinite(item)) return String(item)
    if (typeof item === 'number') return number(item)
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(Object.keys(item).toSorted().map(key => [key, (item as Record<string, unknown>)[key]]))
    }
    return item
  })
}

/** The hashes a scenario is held to, written down from a run that was looked at. */
export interface GoldenRecord {
  frames: number
  final: GoldenHashes
  /** A record written before checkpoints kept their frame and driver values has only the hashes. */
  trajectory: (Pick<GoldenCheckpoint, 'atMs' | 'driver' | 'port'> & Partial<Pick<GoldenCheckpoint, 'frame' | 'values'>>)[]
  observed: GoldenResult['observed']
}

/** Where `result` first parts from `record`, for a failing run's message. */
export function goldenDivergence(record: GoldenRecord, result: GoldenResult): string | null {
  const keys = new Set([...Object.keys(record.final), ...Object.keys(result.final)]) as Set<keyof GoldenHashes>
  const parts = [...keys].filter(key => record.final[key] !== result.final[key])
  if (JSON.stringify(record.observed) !== JSON.stringify(result.observed)) parts.push('observed' as keyof GoldenHashes)
  if (parts.length === 0 && record.frames === result.frames) return null
  const driverAt = result.trajectory.findIndex((point, index) => point.driver !== record.trajectory[index]?.driver)
  const portAt = result.trajectory.findIndex((point, index) => point.port !== record.trajectory[index]?.port)
  const firstDriver = result.trajectory[driverAt]
  const firstPort = result.trajectory[portAt]
  const lines = [`${result.scenario}: ${parts.join(', ') || 'frames'} differ`
    + `; the driver from ${firstDriver ? `${firstDriver.atMs} ms` : 'the last second'}`
    + `, the rig writes from ${firstPort ? `${firstPort.atMs} ms` : firstDriver ? 'never' : 'the last second'}`]
  if (firstDriver) lines.push(...driverParting(record.trajectory[driverAt], firstDriver, result.detail[driverAt]))
  if (firstPort) {
    const writes = result.detail[portAt]?.writes ?? []
    lines.push(`  the rig writes of the second up to frame ${firstPort.frame} (${firstPort.atMs} ms), as this run made them (only their hash is recorded)${writes.length ? ':' : ': none'}`)
    lines.push(...writes.slice(0, DIVERGENCE_LINES).map(write => `    ${write.length > 200 ? `${write.slice(0, 200)}…` : write}`))
    if (writes.length > DIVERGENCE_LINES) lines.push(`    … and ${writes.length - DIVERGENCE_LINES} more`)
  }
  return lines.join('\n')
}

/** How many fields or writes a failure's message lists. */
const DIVERGENCE_LINES = 8

/** The driver fields that differ at the checkpoint where the driver hashes first part. */
function driverParting(recorded: GoldenRecord['trajectory'][number] | undefined, run: GoldenResult['trajectory'][number], detail: GoldenResult['detail'][number] | undefined): string[] {
  const at = `at frame ${run.frame} (${run.atMs} ms)`
  const values = recorded?.values
  if (!values) return [`  ${at}: the record has no driver values to compare (recorded before they were kept)`]
  const fields = [...new Set([...Object.keys(values), ...Object.keys(run.values)])]
    .filter(field => values[field] !== run.values[field])
  if (fields.length === 0) return [`  ${at}: every driver field agrees there; the driver parted in a frame of the second before and came back`]
  const lines = fields.slice(0, DIVERGENCE_LINES).map((field) => {
    const raw = detail?.raw[field]
    return `  ${at}: ${field} recorded ${values[field] ?? 'absent'}, run ${run.values[field] ?? 'absent'} (steps of 1e-6; before rounding ${raw ?? 'absent'})`
  })
  if (fields.length > DIVERGENCE_LINES) lines.push(`  … and ${fields.length - DIVERGENCE_LINES} more fields`)
  return lines
}
