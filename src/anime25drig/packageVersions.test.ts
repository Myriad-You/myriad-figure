import type { Anime25DPlaybackV7 } from '@myriad-you/figure-player'
import type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
import assert from 'node:assert/strict'
import test from 'node:test'
import { ANIME25D_PLAYBACK_VERSIONS_READ, readAnime25DPlayback, writeAnime25DPlayback } from '@myriad-you/figure-player'
import { isLiveMeropeManifest } from '@myriad-you/figure-player/contract'
import { fixtureManifest } from '../testing/manifests.fixture'
import { playManifestWithDefaultDirection } from './defaultPlayerRun.fixture'

/**
 * A package is read by its version: the same package written in version 7 (as the importer writes it), in version 8,
 * in version 9 (the one the player holds those in) and in version 10 (version 9 with an optional `drawing`) passes the
 * same checks and plays the same, frame for frame, its pose corrections included.
 */
const manifests = [fixtureManifest('bust'), fixtureManifest('fullBody')]

/** `manifest` with its package as the player holds it: in version 9. */
function inVersion9(manifest: MeropeRigManifest): MeropeRigManifest {
  return { ...manifest, anime25dPlayback: readAnime25DPlayback(manifest.anime25dPlayback!) }
}

/** `manifest` with its package in version 10, saying nothing of how it is drawn. */
function inVersion10(manifest: MeropeRigManifest): MeropeRigManifest {
  return { ...manifest, anime25dPlayback: { ...readAnime25DPlayback(manifest.anime25dPlayback!), version: 10 } }
}

/** `manifest` with its package written in version 8. */
function inVersion8(manifest: MeropeRigManifest): MeropeRigManifest {
  return { ...manifest, anime25dPlayback: writeAnime25DPlayback(readAnime25DPlayback(manifest.anime25dPlayback!), 8) }
}

test('the importer writes version 7, with its pose-correction axes under the keys of version 7', () => {
  for (const manifest of manifests) {
    const playback = manifest.anime25dPlayback!
    assert.equal(playback.version, 7)
    assert.deepEqual(playback.shellProfile.poseCorrections?.map(c => Object.keys(c.at)), [['angleX', 'angleY']])
    const v9 = readAnime25DPlayback(playback)
    assert.equal(v9.version, 9)
    assert.deepEqual(v9.shellProfile.poseCorrections?.map(c => Object.keys(c.at)), [['headYaw', 'headPitch']])
    assert.equal(JSON.stringify(writeAnime25DPlayback(v9, 7)), JSON.stringify(playback))
    const v8 = writeAnime25DPlayback(v9, 8)
    assert.equal(v8.version, 8)
    assert.deepEqual(v8.shellProfile.poseCorrections?.map(c => Object.keys(c.at)), [['headYaw', 'headPitch']])
    assert.equal(JSON.stringify(writeAnime25DPlayback(readAnime25DPlayback(v8), 7)), JSON.stringify(playback))
  }
})

/** `value` with every object's keys in sorted order, as the server keeps a stored manifest. */
function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.keys(value).toSorted().map(key => [key, sortedKeys((value as Record<string, unknown>)[key])]))
}

test('a package stored with sorted keys reads into version 9 and writes back to version 7 as the same value', async () => {
  for (const manifest of manifests) {
    const stored = sortedKeys(manifest.anime25dPlayback) as Anime25DPlaybackV7
    const again = writeAnime25DPlayback(readAnime25DPlayback(stored), 7)
    assert.deepEqual(again, stored)
    assert.equal(JSON.stringify(sortedKeys(again)), JSON.stringify(stored))
    const sortedManifest = { ...manifest, anime25dPlayback: stored }
    assert.deepEqual(await playManifestWithDefaultDirection(inVersion9(sortedManifest)), await playManifestWithDefaultDirection(manifest))
  }
})

test('a package in any version the player reads is live and plays the same', async () => {
  assert.deepEqual([...ANIME25D_PLAYBACK_VERSIONS_READ], [7, 8, 9, 10])
  for (const manifest of manifests) {
    const [v8, v9, v10] = [inVersion8(manifest), inVersion9(manifest), inVersion10(manifest)]
    assert.deepEqual([manifest, v8, v9, v10].map(it => it.anime25dPlayback!.version), [7, 8, 9, 10])
    for (const it of [manifest, v8, v9, v10]) assert.equal(isLiveMeropeManifest(it), true)
    const v7Run = await playManifestWithDefaultDirection(manifest)
    assert.equal(v7Run.nonFinite, null)
    assert.deepEqual(await playManifestWithDefaultDirection(v8), v7Run)
    assert.deepEqual(await playManifestWithDefaultDirection(v9), v7Run)
    assert.deepEqual(await playManifestWithDefaultDirection(v10), v7Run)
    // The corrections are drawn: without them it draws otherwise, so their axes were read in all four.
    const bare = structuredClone(manifest)
    delete bare.anime25dPlayback!.shellProfile.poseCorrections
    assert.notDeepEqual(await playManifestWithDefaultDirection(bare), v7Run)
  }
})

test('a package of a version the player does not read is not live, and the player refuses it by its version', async () => {
  const [manifest] = manifests
  // One past the newest it reads (10): 11.
  const version = Math.max(...ANIME25D_PLAYBACK_VERSIONS_READ) + 1
  const unread = { ...manifest, anime25dPlayback: { ...manifest.anime25dPlayback!, version } } as unknown as MeropeRigManifest
  assert.equal(isLiveMeropeManifest(unread), false)
  await assert.rejects(playManifestWithDefaultDirection(unread), { name: 'FigureError', code: 'anime25dPlaybackVersion' })
})
