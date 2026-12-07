import type { PlayerDirection } from '../figureDirection'
import type { BehaviorPlan } from '../motion/behavior'
import type { PlayerRun } from './playerHarness.fixture'
import assert from 'node:assert/strict'
import test from 'node:test'
import { Anime25DPlayer } from '../public/anime25drig'
import { NO_TRACE } from '../public/index'
import { realizeAnime25DBehaviorPlan } from '../public/shared/anime25drig'
import { fixtureManifest } from '../testing/manifests.fixture'
import { fakeCanvas, installFakeDom } from './playerHarness.fixture'

// A laugh in what she says smiles in her eyes and the corners of her mouth while she says it (the composer hands
// the co-speech smile to applyAnime25DSpeechExtras), and only while the co-speech gate is open: once she has
// stopped talking the smile goes, even while the laugh's unit is still playing.

const FRAME = 1 / 60
const SPEAK_UNTIL = 2.5
const UNIT_END_MS = 8_000

/** Co-speech has the pose whenever she speaks; nothing idle happens on its own. */
const QUIET: PlayerDirection = {
  createPoseArbiter: () => ({
    occupancy: (_dt, situation) => ({
      glance: 0,
      random: 0,
      coSpeech: situation.speaking ? 1 : 0,
      groove: 0,
      thinking: 0,
      speechMouth: situation.speaking ? 1 : 0,
      grooveMouth: 0,
    }),
  }),
  createIdlePicker: () => ({
    firstDelaySeconds: () => 1e9,
    resumeDelaySeconds: () => 1e9,
    choose: () => ({ action: 'headDrift', durationSeconds: 3, direction: 1, intensity: 0, mood: null, restSeconds: 1e9 }),
  }),
  createGrooveChoreographer: () => ({ setTrack: () => {}, motif: () => null, nod: () => null }),
  createGlancePicker: () => ({
    firstDelaySeconds: () => 1e9,
    resumeDelaySeconds: () => 1e9,
    turnDelaySeconds: () => 1e9,
    lateDelaySeconds: () => 1e9,
    choose: () => ({ gazeX: 0, gazeY: 0, manner: { turnShare: 1, pace: 1, rollAndTorso: false, rollScale: 1, rollWalk: 0, rollReach: 1, rollPace: 1, waitForRoll: false, waitForTorso: false } }),
    holdSeconds: () => 1e9,
  }),
  createThinkingPicker: () => ({
    start: () => 1e9,
    shift: () => ({ checkIn: false, pose: { angleX: 0, angleY: 0, angleZ: 0, eyeX: 0, eyeY: 0, brow: 0, mouthCY: 0, mouthCAng: 0, mouthScale: 0 } }),
    holdSeconds: () => 1e9,
  }),
}

/** One co-speech behavior of `form` from 0 ms, lasting past the line it goes with. */
function linePlan(form: 'laugh' | 'accent'): BehaviorPlan {
  const peg = (name: string, atMs: number) => ({ id: `line:${name}`, atMs, revision: 0 })
  return {
    id: 'speech:line',
    originMs: 0,
    pegs: [peg('start', 0), peg('ready', 150), peg('stroke-start', 300), peg('stroke-peak', 600), peg('stroke-end', 2_000), peg('relax', 7_000), peg('end', UNIT_END_MS)],
    behaviors: [{
      id: 'line:behavior',
      function: 'express',
      kind: 'state',
      source: 'coSpeech',
      resources: ['body.head', 'face.expression'],
      channels: ['expression', 'headBody'],
      timing: { start: 'line:start', ready: 'line:ready', strokeStart: 'line:stroke-start', strokePeak: 'line:stroke-peak', strokeEnd: 'line:stroke-end', relax: 'line:relax', end: 'line:end' },
      form: { family: 'co-speech', id: form },
      intensity: 1,
      quality: { extent: 1, power: 1 },
    }],
  }
}

interface Sampled { speaking: { eyeSmile: number; lipCurve: number }[]; after: { eyeSmile: number; lipCurve: number } }

/** Says a line with `form` on it for SPEAK_UNTIL seconds, then is quiet: her face every half second from 1 s on, and 2 s after. */
async function sayLine(form: 'laugh' | 'accent'): Promise<Sampled> {
  const restore = installFakeDom()
  const run: PlayerRun = { nonFinite: null, drawn: 0x811C9DC5 }
  const manifest = fixtureManifest('bust')
  const player = new Anime25DPlayer(fakeCanvas(run) as unknown as HTMLCanvasElement, manifest.anime25dPlayback!, manifest, NO_TRACE, QUIET)
  try {
    await player.loadAtlas(manifest.textures[0].url)
    player.resize(300, 400, 1)
    // Speaking is setSpeechActive alone: the driver starts with `talking` on, which would keep her speaking.
    player.setTarget({ talking: false, idleSway: false, autoBlink: false, followPointer: false, eyeSmile: 0, lipCurve: 0 })
    const realization = realizeAnime25DBehaviorPlan(linePlan(form), 0)
    assert.deepEqual(realization.reports.map(report => report.result), ['accepted'])
    player.setBehaviorMotionUnits(realization.units, 0)
    player.setSpeechActive(true)
    const speaking: Sampled['speaking'] = []
    const face = () => {
      const current = player.getCurrent()
      return { eyeSmile: current.eyeSmile, lipCurve: current.lipCurve }
    }
    for (let frame = 1; frame <= Math.round(SPEAK_UNTIL / FRAME); frame += 1) {
      player.tick(FRAME)
      if (frame % 30 === 0 && frame >= 60) speaking.push(face())
    }
    player.setSpeechActive(false)
    // Two seconds on the laugh's unit is still playing (it ends at UNIT_END_MS); only the gate has closed.
    for (let frame = 1; frame <= 120; frame += 1) player.tick(FRAME)
    assert.equal(run.nonFinite, null)
    return { speaking, after: face() }
  } finally {
    player.dispose()
    restore()
  }
}

test('a laugh in her words smiles in her eyes and mouth while she says it, and not after', async () => {
  const laugh = await sayLine('laugh')
  const accent = await sayLine('accent')
  assert.ok(laugh.speaking.length >= 3)
  laugh.speaking.forEach((face, index) => {
    const plain = accent.speaking[index]!
    assert.ok(face.eyeSmile > 0.2, `eyeSmile ${face.eyeSmile} at sample ${index}`)
    assert.ok(face.eyeSmile > plain.eyeSmile + 0.2, `eyeSmile ${face.eyeSmile} against ${plain.eyeSmile} at sample ${index}`)
    assert.ok(face.lipCurve > plain.lipCurve + 0.1, `lipCurve ${face.lipCurve} against ${plain.lipCurve} at sample ${index}`)
  })
  assert.ok(Math.abs(laugh.after.eyeSmile) < 0.02, `eyeSmile ${laugh.after.eyeSmile} after the line`)
  assert.ok(Math.abs(laugh.after.lipCurve - accent.after.lipCurve) < 0.02, `lipCurve ${laugh.after.lipCurve} after the line`)
})
