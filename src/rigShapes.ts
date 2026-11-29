import type { AuthoredExpressionKind, CharacterAssetProfile, DocumentTurnKeyforms, MeropeRigImportSource, RigRect } from '@myriad-you/figure-player/contract'
import type { ArmVariantGesture } from '@myriad-you/figure-player/internals'

// What rig tools take and give, and the colours a page shows their reconciliation in: a page names these whether or
// not the tools are in the build. The tools themselves are not here.

/**
 * A gesture arm the image model drew on the portrait: `side` is the arm it
 * changed on the picture, `hand` points on that hand and `keypoints` the pose
 * model's joints on the whole picture (COCO-WholeBody `[x, y, score]`), in
 * the portrait's pixels.
 */
export interface ArmVariantSource {
  gesture: ArmVariantGesture
  side: 'left' | 'right'
  url: string
  hand?: ReadonlyArray<readonly [number, number]>
  keypoints?: ReadonlyArray<readonly [number, number, number]>
}

/**
 * The joints the backend found on a master portrait (DWPose, COCO-WholeBody):
 * `[x, y, score]` per keypoint, in that portrait's own pixels.
 */
export interface DetectedSkeleton {
  sourceMasterAssetId: string
  model: string
  width: number
  height: number
  keypoints: ReadonlyArray<readonly [number, number, number]>
}

export type RigPsdImportStage = 'validated' | 'packing'

export interface RigPsdImportOptions {
  sourceMasterAssetId: string
  /** Where the API serving the master portrait lives; empty is the page's own origin. */
  apiUrl: string
  onStage?: (stage: RigPsdImportStage) => void
  sourceGenerationFingerprint?: string
  signal?: AbortSignal
  expressions?: ReadonlyArray<{ kind: AuthoredExpressionKind; url: string }>
  /** Gesture arms drawn on the portrait; only a bust takes them. */
  armVariants?: ReadonlyArray<ArmVariantSource>
  /** The bust by default. */
  profile?: CharacterAssetProfile
  skeleton?: DetectedSkeleton
  /** The picture the decomposition was cut from when it is not the master itself (an enlarged figure's). */
  referenceUrl?: string
}

/**
 * Why the rest composite disagrees with the source illustration at a spot:
 * - `buried`: a lower layer holds the right art but another layer covers it.
 * - `missing`: the illustration shows art there that no layer carries.
 * - `spurious`: a layer paints where the illustration shows only background.
 * - `mismatch`: the visible layer holds different art and none below fits.
 */
export type Anime25DPsdDefectKind =
  'buried' | 'missing' | 'spurious' | 'mismatch'

export interface Anime25DPsdDefectRegion {
  kind: Anime25DPsdDefectKind
  /** Pixels in PSD document space. */
  area: number
  box: RigRect
  /** The covered layer for `buried`, else the visible layer, if any. */
  role: string | null
}

export interface Anime25DPsdReconciliation {
  status: 'reconciled' | 'reference-mismatch'
  /** Share of opaque composite pixels whose colour matches the source. */
  agreement: number
  /** Opaque composite pixels compared against the source. */
  contentArea: number
  /** False when the source background is not flat enough to tell art from it. */
  backgroundKnown: boolean
  regions: Anime25DPsdDefectRegion[]
  /** Regions import already fixed; `regions` lists what remains after that. */
  repairs: { revealed: number; recovered: number }
  /** Source-shaded overview of the content with defect pixels coloured. */
  heatmap: { width: number; height: number; data: Uint8ClampedArray } | null
}

export const ANIME25D_PSD_DEFECT_COLORS: Readonly<
  Record<Anime25DPsdDefectKind, readonly [number, number, number]>
> = {
  buried: [168, 85, 247],
  missing: [239, 68, 68],
  spurious: [59, 130, 246],
  mismatch: [245, 158, 11],
}

export const ANIME25D_PSD_REPAIRED_COLOR = [34, 197, 94] as const

/**
 * What a fading part uncovers. A decomposed portrait composites back to the
 * original at rest, yet a blink or a spoken vowel fades a part off the skin
 * meant to lie below it; wherever that skin was never painted, the rig opens a
 * hole. Holes are transparent pixels the skin's own paint closes in on, so the
 * silhouette is never counted, and hair behind the face cannot hide a face
 * left unpainted. (A glance needs no check: irises are clipped to the white.)
 */
export type MotionExposureCheck = 'face-under-eyes' | 'face-under-mouth'

export interface MotionExposureFinding {
  check: MotionExposureCheck
  side: 'left' | 'right' | null
  /** Hole pixels the motion uncovers, as a share of the moving part's paint. */
  share: number
  /** Where the hole opens, in layer (canvas) pixels. */
  bounds: { x: number; y: number; width: number; height: number }
}

export interface PreparedAnime25DRigImport {
  atlas: Blob
  analysisReference: Blob
  source: MeropeRigImportSource
  partCount: number
  /** Diagnosis against the source illustration; absent without one. */
  reconciliation: Anime25DPsdReconciliation | null
  /** Holes a blink or a spoken vowel would open in the face. */
  motionExposure: MotionExposureFinding[]
  /** The document and where the playback frame cuts it, for keys measured on the document. */
  documentFrame: { width: number; height: number; x: number; y: number }
}

export type PreparedRigPsdImport = PreparedAnime25DRigImport

export type RigDiagnosticSeverity = 'error' | 'warning' | 'info'

export interface RigDiagnostic {
  code: string
  severity: RigDiagnosticSeverity
  message: string
  clipId?: string
  boneId?: string
}

export interface RigDiagnosticReport {
  profile?: 'face-rig' | 'anime25d'
  score: number
  issues: RigDiagnostic[]
  capabilities: {
    facial: boolean
    lipSync: boolean
    gaze: boolean
    secondaryMotion: boolean
    facialVariants: boolean
    deformableSkinning: boolean
    outfitAware: boolean
    collisionAware: boolean
    presentationCoverage: boolean
  }
}

/** One step of an import and the milliseconds it took. */
export type ImportLap = readonly [name: string, ms: number]

/**
 * A picture file: PNG (8-bit or 16-bit; an interlaced one of 8 bits or more)
 * or JPEG (8-bit baseline or progressive, grey or colour).
 */
export type RigPicture = Uint8Array

/** What the import in Node (`./rig/node`) takes besides the PSD. */
export interface NodeRigPsdImportOptions {
  sourceMasterAssetId: string
  /** The portrait the decomposition was cut from: the master, or the enlarged figure's picture. */
  sourceMaster: RigPicture
  sourceGenerationFingerprint?: string
  /** Image-model redraws of the portrait, cut into authored expression parts. */
  expressions?: ReadonlyArray<{ kind: AuthoredExpressionKind; picture: RigPicture }>
  /** Gesture arms drawn on the portrait; only a bust takes them. */
  armVariants?: ReadonlyArray<Omit<ArmVariantSource, 'url'> & { picture: RigPicture }>
  /** The bust by default. */
  profile?: CharacterAssetProfile
  /** Joints found on the portrait, to bind the rig to. */
  skeleton?: DetectedSkeleton
  /** Turn keys measured on this decomposition, as its job gives them; left out when they are not keys. */
  turnKeyforms?: DocumentTurnKeyforms
  onStage?: (stage: RigPsdImportStage) => void
  /** Measures where the time goes; the import itself is the same. */
  timing?: boolean
  /** Stops the import between its steps, with the signal's reason. */
  signal?: AbortSignal
}

export interface NodeRigPsdImport {
  /** What the browser import gives the page: the rig, the atlas and the reference picture (PNG files), the findings. */
  prepared: PreparedAnime25DRigImport
  laps?: ImportLap[]
}
