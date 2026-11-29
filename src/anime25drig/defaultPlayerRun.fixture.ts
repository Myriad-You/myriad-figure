import type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
import type { PlayerRun } from './playerHarness.fixture'
import { Anime25DPlayer } from '../defaultDirection/figure'
import { fakeCanvas, installFakeDom } from './playerHarness.fixture'

/**
 * Builds the public player (DEFAULT_DIRECTION) on a manifest, loads its package, plays it through its ranges and
 * (`swap`) swaps it in again, with the GPU, the DOM and chance stood in for: the same manifest draws the same, every
 * time. Everything the manifest reaches on the CPU runs as it does on a page.
 */
export async function playManifestWithDefaultDirection(manifest: MeropeRigManifest, frames = 4, swap = true): Promise<PlayerRun> {
  const run: PlayerRun = { nonFinite: null, drawn: 0x811C9DC5 }
  const restore = installFakeDom()
  try {
    const player = new Anime25DPlayer(fakeCanvas(run) as unknown as HTMLCanvasElement, manifest.anime25dPlayback!, manifest)
    try {
      await player.loadAtlas(manifest.textures[0].url)
      player.resize(300, 400, 1)
      play(player, frames)
      if (swap) {
        await player.replaceLivePackage(manifest.anime25dPlayback!, manifest, manifest.textures[0].url)
        play(player, frames)
      }
      player.inspect()
      player.debugSnapshot()
      player.hitTestTouch(150, 120)
    } finally {
      player.dispose()
    }
  } finally {
    restore()
  }
  return run
}

function play(player: Anime25DPlayer, frames: number): void {
  for (let frame = 0; frame < frames; frame += 1) {
    const at = frames > 1 ? (frame / (frames - 1)) * 2 - 1 : 1
    player.setTarget({
      headYaw: at, headPitch: -at, headRoll: at, bodyLean: at, jaw: Math.abs(at), lidL: 1 - Math.abs(at),
      handWaveL: frame > 1 ? 1 : 0, eyeCry: frame === 2 ? 1 : 0, thinking: frame === 3,
    })
    player.tick(0.25)
  }
}
