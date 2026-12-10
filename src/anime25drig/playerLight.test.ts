import type { FigureLight } from '@myriad-you/figure-player'
import type { PlayerRun } from './playerHarness.fixture'
import assert from 'node:assert/strict'
import test from 'node:test'
import { FIGURE_LIGHT_PRESETS } from '@myriad-you/figure-player'
import { Anime25DPlayer } from '../public/anime25drig'
import { fixtureManifest } from '../testing/manifests.fixture'
import { fakeCanvas, installFakeDom } from './playerHarness.fixture'

// The player hands the light to its stage as asked (setLight, light) and asks for none on its own: a player nobody
// lit draws as one that was lit and then put out at once.

const manifest = fixtureManifest('bust')

/** A player run for a second; `light` is called once its atlas is in. What it gave the GPU, and the light it ended in. */
async function run(light: (player: Anime25DPlayer) => void): Promise<{ run: PlayerRun, rim: number, key: number }> {
  const restore = installFakeDom()
  const drawn: PlayerRun = { nonFinite: null, drawn: 0x811C9DC5 }
  const player = new Anime25DPlayer(fakeCanvas(drawn) as unknown as HTMLCanvasElement, manifest.anime25dPlayback!, manifest)
  try {
    await player.loadAtlas(manifest.textures[0]!.url)
    player.resize(300, 400, 1)
    light(player)
    for (let frame = 0; frame < 60; frame += 1) player.tick(1 / 60)
    return { run: drawn, rim: player.light().rimStrength, key: player.light().keyStrength }
  } finally {
    player.dispose()
    restore()
  }
}

test('a player is unlit until asked, and draws a light it is asked for', async () => {
  const unlit = await run(() => {})
  assert.equal(unlit.rim, 0)
  assert.equal(unlit.key, 0)
  const lit = await run(player => player.setLight(FIGURE_LIGHT_PRESETS.lit, { immediate: true }))
  assert.equal(lit.run.nonFinite, null)
  assert.equal(lit.rim, FIGURE_LIGHT_PRESETS.lit.rim.strength)
  assert.equal(lit.key, FIGURE_LIGHT_PRESETS.lit.key.strength)
  assert.notEqual(lit.run.drawn, unlit.run.drawn)
})

/** Half a second drawn, then `then` and the GPU's record started afresh, then another half second: what that gave it. */
async function afterHalf(first: (player: Anime25DPlayer) => void, then: (player: Anime25DPlayer) => void): Promise<PlayerRun> {
  const restore = installFakeDom()
  const drawn: PlayerRun = { nonFinite: null, drawn: 0x811C9DC5 }
  const player = new Anime25DPlayer(fakeCanvas(drawn) as unknown as HTMLCanvasElement, manifest.anime25dPlayback!, manifest)
  try {
    await player.loadAtlas(manifest.textures[0]!.url)
    player.resize(300, 400, 1)
    first(player)
    for (let frame = 0; frame < 30; frame += 1) player.tick(1 / 60)
    then(player)
    drawn.drawn = 0x811C9DC5
    for (let frame = 0; frame < 30; frame += 1) player.tick(1 / 60)
    return drawn
  } finally {
    player.dispose()
    restore()
  }
}

test('a light put out at once draws as none at all, before its first frame or after it has drawn', async () => {
  const unlit = await run(() => {})
  const putOut = await run((player) => {
    player.setLight(FIGURE_LIGHT_PRESETS.backlight, { immediate: true })
    player.setLight(null, { immediate: true })
  })
  assert.equal(putOut.rim, 0)
  assert.equal(putOut.run.drawn, unlit.run.drawn)
  const never = await afterHalf(() => {}, () => {})
  const lit = await afterHalf(player => player.setLight(FIGURE_LIGHT_PRESETS.backlight, { immediate: true }), () => {})
  const litThenOut = await afterHalf(player => player.setLight(FIGURE_LIGHT_PRESETS.backlight, { immediate: true }), player => player.setLight(null, { immediate: true }))
  assert.notEqual(lit.drawn, never.drawn)
  assert.equal(litThenOut.drawn, never.drawn)
})

test('a light asked for without immediate is eased toward', async () => {
  const rim: FigureLight = { rim: { strength: 0.6 } }
  const restore = installFakeDom()
  const player = new Anime25DPlayer(fakeCanvas({ nonFinite: null, drawn: 0 }) as unknown as HTMLCanvasElement, manifest.anime25dPlayback!, manifest)
  try {
    await player.loadAtlas(manifest.textures[0]!.url)
    player.resize(300, 400, 1)
    player.setLight(rim)
    player.tick(1 / 60)
    const early = player.light().rimStrength
    assert.ok(early > 0 && early < 0.6, `eased: ${early}`)
    for (let frame = 0; frame < 60; frame += 1) player.tick(1 / 60)
    const later = player.light().rimStrength
    assert.ok(later > early && later <= 0.6, `on its way: ${later}`)
  } finally {
    player.dispose()
    restore()
  }
})
