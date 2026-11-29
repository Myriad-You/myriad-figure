import type { Anime25DPlaybackV7 } from '@myriad-you/figure-player'
import type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
import { CHARACTER_ASSET_PROFILES, RIG_IR_VERSION, RIG_SCHEMA_VERSION } from '@myriad-you/figure-player/contract'

// A small figure written out by hand: a few flat drawings for each of the face, eyes, brows, mouth shapes, hair,
// torso and arms, one raised arm to wave with (and, standing, skirt and legs), with every block a package must carry set to plain values. It is
// legal as a server hands it back, and enough for the player, the runtime and the golden runs to do all they do.

type Box = readonly [x: number, y: number, w: number, h: number]
type Layer = Anime25DPlaybackV7['layers'][number]

interface Drawing {
  name: string
  role: string
  group: 'head' | 'body'
  box: Box
  side?: 'L' | 'R'
  fade?: Layer['fade']
  hair?: boolean
  /** A gesture arm: the left arm raised in a wave, with a plain model of it. */
  wave?: boolean
}

const BUST_DRAWINGS: readonly Drawing[] = [
  { name: 'back hair', role: 'back-hair', group: 'head', box: [56, 40, 144, 180], hair: true },
  { name: 'right arm', role: 'handwear', group: 'body', box: [36, 236, 40, 140], side: 'R' },
  { name: 'left arm', role: 'handwear', group: 'body', box: [180, 236, 40, 140], side: 'L' },
  { name: 'top', role: 'topwear', group: 'body', box: [52, 216, 152, 168] },
  { name: 'face', role: 'face', group: 'head', box: [72, 70, 112, 124] },
  { name: 'left white', role: 'eyewhite', group: 'head', box: [138, 112, 30, 16], side: 'L', fade: 'eyeOpen' },
  { name: 'right white', role: 'eyewhite', group: 'head', box: [88, 112, 30, 16], side: 'R', fade: 'eyeOpen' },
  { name: 'left iris', role: 'irides', group: 'head', box: [146, 112, 14, 16], side: 'L', fade: 'eyeOpen' },
  { name: 'right iris', role: 'irides', group: 'head', box: [96, 112, 14, 16], side: 'R', fade: 'eyeOpen' },
  { name: 'left lid', role: 'eye-close', group: 'head', box: [138, 118, 30, 6], side: 'L', fade: 'eyeClose' },
  { name: 'right lid', role: 'eye-close', group: 'head', box: [88, 118, 30, 6], side: 'R', fade: 'eyeClose' },
  { name: 'left brow', role: 'eyebrow', group: 'head', box: [138, 98, 30, 6], side: 'L' },
  { name: 'right brow', role: 'eyebrow', group: 'head', box: [88, 98, 30, 6], side: 'R' },
  { name: 'closed mouth', role: 'mouth-close', group: 'head', box: [112, 162, 32, 4], fade: 'mouthClose' },
  { name: 'open mouth', role: 'mouth-open', group: 'head', box: [112, 156, 32, 16], fade: 'mouthOpen' },
  { name: 'fringe', role: 'front-hair', group: 'head', box: [64, 46, 128, 64], hair: true },
  { name: 'waving left arm', role: 'arm-variant', group: 'body', box: [176, 150, 48, 120], side: 'L', fade: 'armVariant', wave: true },
]

/**
 * A raised arm on its `w` × `h` drawing, measured as simply as the model allows: a straight arm from the shoulder at
 * the bottom to the hand at the top, of even thickness, a hand of five short fingers, flat colours.
 */
function waveModel(w: number, h: number): NonNullable<NonNullable<Layer['armVariant']>['model']> {
  const radius = Array.from({ length: 8 }, () => w * 0.18)
  const wrist: [number, number] = [w / 2, h * 0.2]
  const hand = Array.from({ length: 21 }, (_, i): [number, number] =>
    i === 0 ? wrist : [w * (0.3 + 0.1 * ((i - 1) % 5)), h * (0.15 - 0.02 * Math.floor((i - 1) / 5))])
  const box = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  return {
    upper: h * 0.4,
    fore: h * 0.35,
    radius,
    cuff: 0.85,
    bareShift: 0,
    restEnd: 0.5,
    restReach: radius.map(() => null),
    rest: { shoulder: [w / 2, h, 0], elbow: [w / 2, h * 1.4, 0], wrist: [w / 2, h * 1.75, 0] },
    raised: { shoulder: [w / 2, h, 0], elbow: [w / 2, h * 0.6, 0], wrist: [w / 2, h * 0.2, 0] },
    hand,
    fingers: [3, 4, 4, 4, 3],
    fingerProfile: [],
    keyProfile: [],
    palmOutline: null,
    hiddenFingers: [],
    skin: [235, 215, 200],
    shade: [205, 180, 165],
    line: [90, 70, 70],
    handOutline: [box(w * 0.25, 0, w * 0.75, h * 0.25)],
    armOutline: [box(w * 0.32, h * 0.2, w * 0.68, h)],
  } as NonNullable<NonNullable<Layer['armVariant']>['model']>
}

const STANDING_DRAWINGS: readonly Drawing[] = [
  ...BUST_DRAWINGS,
  { name: 'skirt', role: 'bottomwear', group: 'body', box: [64, 360, 128, 120] },
  { name: 'legs', role: 'legwear', group: 'body', box: [92, 460, 72, 150] },
]

const MOUTHS = ['mouthClose', 'mouthOpen', 'mouthWide', 'mouthRound', 'mouthNarrow', 'mouthManiac'] as const

function playback(drawings: readonly Drawing[], height: number): Anime25DPlaybackV7 {
  const columns = Math.ceil(Math.sqrt(drawings.length))
  const cell = 1 / columns
  const layers: Layer[] = drawings.map((drawing, index) => {
    const [x, y, w, h] = drawing.box
    return {
      name: drawing.name,
      role: drawing.role,
      z: index,
      depth: drawing.group === 'head' ? 1 : 0,
      group: drawing.group,
      phys: drawing.hair ? 'hair' : null,
      fade: drawing.fade ?? null,
      side: drawing.side ?? null,
      x,
      y,
      w,
      h,
      atlas: { x: (index % columns) * cell, y: Math.floor(index / columns) * cell, w: cell * 0.95, h: cell * 0.95 },
      strands: [],
      ...(drawing.wave ? { armVariant: { gesture: 'wave', lift: 'whole', model: waveModel(w, h) } } : {}),
    } as Layer
  })
  const mouth = { x0: 112, y0: 156, x1: 144, y1: 172, cx: 128, cy: 164 }
  const eye = (x0: number) => ({ x0, y0: 112, x1: x0 + 30, y1: 128, icx: x0 + 15, icy: 120, closeY: 121 })
  return {
    kind: 'anime-2.5d-rig',
    version: 7,
    engine: 'Anime2.5DRig',
    engineUrl: 'https://github.com/852wa/Anime2.5DRig',
    license: 'MIT',
    copyright: 'Copyright (c) 2026 hakoniwa',
    pixelCanvas: { width: 256, height },
    layers,
    anchors: {
      face: { x0: 72, y0: 70, x1: 184, y1: 194, cx: 128, cy: 132 },
      neckPivot: { x: 128, y: 204 },
      neckTop: 194,
      neckBottom: 228,
      bodyPivot: { x: 128, y: 320 },
      mouth,
      faceScale: 0.4,
      eyeL: eye(138),
      eyeR: eye(88),
    },
    mouthProfile: {
      version: 1,
      source: 'bounds-fallback',
      silhouettes: MOUTHS.map((material, index) => ({
        material,
        centerX: 128,
        centerY: 164,
        width: 32 - index,
        height: 4 + index * 3,
        leftCornerY: 164,
        rightCornerY: 164,
        fillRatio: 1,
        aperture: 0.2 + index * 0.2,
      })),
      bridges: MOUTHS.flatMap((first, i) => MOUTHS.slice(i + 1).map(second => ({
        first,
        second,
        widthScale: 0.9,
        heightScale: 0.8,
        neutralization: 0.5,
        centerOffsetX: 0,
        centerOffsetY: 0,
      }))),
    },
    chestProfile: {
      version: 2,
      enabled: false,
      source: 'geometry-fallback',
      centerX: 128,
      centerY: 264,
      radiusX: 60,
      radiusY: 30,
      visibleScale: 0,
      motionScale: 0,
      frequencyScale: 1,
      supportScale: 0,
      garmentMotionScale: 0,
      confidence: 0,
    },
    shellProfile: {
      version: 1,
      source: 'authored',
      enabled: true,
      blend: 0.5,
      head: { centerX: 128, centerY: 128, radiusX: 64, radiusY: 66, radiusZ: 48 },
      faceProfile: {
        enabled: true,
        startY: 70,
        endY: 196,
        points: [{ v: 0.1, z: 0.1 }, { v: 0.3, z: 0.05 }, { v: 0.5, z: 0.25 }, { v: 0.7, z: 0.05 }, { v: 0.9, z: 0.1 }],
      },
      hair: {
        centerX: 128,
        centerY: 120,
        radiusX: 72,
        radiusY: 76,
        radiusZ: 52,
        frontGap: 0.15,
        frontBulge: 1,
        backDepth: 0.3,
        crownRound: 0.2,
        hairlinePin: { enabled: false, mode: 'rectangle', centerX: 0, centerY: -0.5, halfWidth: 1, halfHeight: 0.3, feather: 0.05 },
      },
      torso: { enabled: true, blend: 0.5, centerX: 128, radiusX: 90, radiusZ: 50 },
      poseCorrections: [{ surface: 'head', at: { angleX: 1, angleY: -1 }, patches: [{ x: 0, y: 0, radiusX: 0.4, radiusY: 0.4, dx: 0.03, dy: 0 }] }],
    },
  } as Anime25DPlaybackV7
}

function manifest(profile: 'bust' | 'fullBody'): MeropeRigManifest {
  const height = profile === 'bust' ? 384 : 640
  const anime25dPlayback = playback(profile === 'bust' ? BUST_DRAWINGS : STANDING_DRAWINGS, height)
  const bones = [
    { id: 'root', parent: null, pivot: { x: 0.5, y: 1 } },
    { id: 'body', parent: 'root', pivot: { x: 0.5, y: 0.6 } },
    { id: 'head', parent: 'body', pivot: { x: 0.5, y: 0.5 } },
  ]
  const at = (value: number, size: number) => value / size
  return {
    schemaVersion: RIG_SCHEMA_VERSION,
    rigIrVersion: RIG_IR_VERSION,
    characterAssetContractVersion: CHARACTER_ASSET_PROFILES[profile].contractVersion,
    ...(profile === 'fullBody' ? { profile } : {}),
    sourceMasterAssetId: '/api/merope/portrait.png',
    sourceGenerationFingerprint: 'f'.repeat(64),
    quality: 'layered-2d',
    canvas: { width: 1, height: height / 256 },
    textures: [{ id: 'atlas', url: `/api/merope/rig/assets/${'b'.repeat(64)}`, width: 256, height: 256 }],
    bones,
    parts: anime25dPlayback.layers.map((layer, index) => ({
      id: `part-${index}`,
      textureId: 'atlas',
      zIndex: index * 10,
      opacity: 1,
      vertices: [[0, 0], [1, 0], [0, 1]].map(([u, v]) => ({
        position: { x: at(layer.x + layer.w / 2, 256), y: at(layer.y + layer.h / 2, 256) },
        uv: { x: u!, y: v! },
        joints: [layer.group === 'head' ? 2 : 1, 0, 0, 0] as [number, number, number, number],
        weights: [1, 0, 0, 0] as [number, number, number, number],
      })),
      indices: [0, 1, 2],
    })),
    motionProfile: {
      seed: 1,
      breath: { minFrequencyHz: 0.2, maxFrequencyHz: 0.25, amplitude: 0.003 },
      blink: { minIntervalSeconds: 3, maxIntervalSeconds: 6, durationSeconds: 0.2, doubleChance: 0 },
      secondary: { enabled: true, frequencyHz: 2, dampingRatio: 0.6, response: 0.5 },
    },
    semantics: { bones: { root: 'root', torso: 'body', head: 'head' }, chains: { torso: ['root', 'body', 'head'] }, secondaryBoneIds: [] },
    spatialProfile: { collisionVolumes: [{ id: 'body', boneId: 'body', offset: { x: 0, y: 0 }, radius: { x: 0.25, y: 0.3 }, padding: 0 }] },
    anime25dPlayback,
  } as MeropeRigManifest
}

/** A legal manifest of each profile, as a server hands one back; the same value every time. */
export function fixtureManifest(profile: 'bust' | 'fullBody'): MeropeRigManifest {
  return structuredClone(manifest(profile))
}
