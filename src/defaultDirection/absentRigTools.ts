import type { Anime25DPlaybackV7 } from '@myriad-you/figure-player'
import type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
import type { Anime25DMouthProfile } from '@myriad-you/figure-player/internals'
import type { Psd } from 'ag-psd'
import type { MotionExposureFinding, NodeRigPsdImport, NodeRigPsdImportOptions, PreparedAnime25DRigImport, PreparedRigPsdImport, RigDiagnosticReport, RigPsdImportOptions } from '../rigShapes'
import { FigureError } from '../errors'

// Stand-ins for rig tools this package does not have: the names and call shapes a page calls them by, each failing at
// once with `rigToolsAbsent`, whose `tool` param is the name called. One that returns a promise rejects; the others
// throw.

function absent(tool: string): FigureError {
  return new FigureError('rigToolsAbsent', { tool })
}

/** Rejects: this build cannot import a PSD. */
export function prepareRigPsdImport(_file: File, _options: RigPsdImportOptions): Promise<PreparedRigPsdImport> {
  return Promise.reject(absent('prepareRigPsdImport'))
}

/** Throws: the diagnosis is part of the rig tools. */
export function diagnoseRig(_manifest: MeropeRigManifest, _motionExposure?: readonly MotionExposureFinding[]): RigDiagnosticReport {
  throw absent('diagnoseRig')
}

/** Rejects: this build cannot import a PSD in Node either. */
export function compileRigPsdInNode(_psd: Uint8Array | ArrayBuffer, _options: NodeRigPsdImportOptions): Promise<NodeRigPsdImport> {
  return Promise.reject(absent('compileRigPsdInNode'))
}

/** What the importer's own entry point takes; in this build any options are taken and refused. */
export interface Anime25DRigPsdOptions {
  sourceMasterAssetId: string
  [option: string]: unknown
}

/** Rejects (testing). */
export function prepareAnime25DRigPsd(_psd: Psd, _options: Anime25DRigPsdOptions): Promise<PreparedAnime25DRigImport> {
  return Promise.reject(absent('prepareAnime25DRigPsd'))
}

/** Throws (testing): the synthetic PSD is the importer's fixture. */
export function syntheticSeeThroughPsd(): Psd {
  throw absent('syntheticSeeThroughPsd')
}

/** Throws (testing). */
export function analyzeAnime25DMouthProfile(..._args: readonly unknown[]): Anime25DMouthProfile {
  throw absent('analyzeAnime25DMouthProfile')
}

/** Throws (testing). */
export function buildAnime25DPlayback(_input: unknown): Anime25DPlaybackV7 {
  throw absent('buildAnime25DPlayback')
}
