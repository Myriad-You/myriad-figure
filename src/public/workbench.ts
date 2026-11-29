// `./workbench`: what a rig workbench needs: expression presets, pose corrections and where they are on screen,
// motion probes, PSD reconciliation types and colours, a preview scope.
// scripts/boundaries.mjs keeps this file to the mechanism.

export { mappedControlValue } from '../anime25drig/actingField'
export { BODY_CONTROL_DRIVERS } from '../anime25drig/directedPose'
export { ANGRY_EXPRESSION_PRESET, CRY_EXPRESSION_PRESET, DIZZY_EXPRESSION_PRESET, LOVESTRUCK_EXPRESSION_PRESET, MANIAC_EXPRESSION_PRESET, SILLY_EXPRESSION_PRESET, SPEECHLESS_EXPRESSION_PRESET, SQUEEZE_EXPRESSION_PRESET, THINKING_EXPRESSION_PRESET } from '../anime25drig/expressionPresets'
export type { Anime25DDebugSnapshot, Anime25DInspection, Anime25DLayerView } from '../anime25drig/player'
export { PreviewMotionScope } from '../motion/previewScope'
export type { Anime25DPsdDefectKind, Anime25DPsdReconciliation } from '../rigShapes'
export { ANIME25D_PSD_DEFECT_COLORS, ANIME25D_PSD_REPAIRED_COLOR } from '../rigShapes'
export type { Anime25DDriver } from '@myriad-you/figure-player'
export { FACE_PRESETS, PLAIN_FACE, SCORE_MOVES, tierExtent } from '@myriad-you/figure-player/contract'
export type { Anime25DPart, Anime25DPartProfile } from '@myriad-you/figure-player/internals'
export { ANIME25D_PROJECT_NAME, ANIME25D_PROJECT_URL, CREDITED_AUTHORS } from '@myriad-you/figure-player/workbench'
export { WORKBENCH_DRIVER } from '@myriad-you/figure-player/workbench'
export type { Anime25DMotionEnvelopeProbeId } from '@myriad-you/figure-player/workbench'
export { ANIME25D_MOTION_ENVELOPE_PROBES } from '@myriad-you/figure-player/workbench'
export type { PoseCorrectionV7 } from '@myriad-you/figure-player/workbench'
export { isPoseCorrections, isPoseCorrectionsV7, poseCorrectionsFromV7, poseCorrectionsToV7 } from '@myriad-you/figure-player/workbench'
export { clientDeltaToPoseCorrection, pickPoseCorrectionAtClient, poseCorrectionStageRect, projectPoseCorrectionToClient } from '@myriad-you/figure-player/workbench'
export type { PoseCorrectionRegion, PoseCorrectionStagePick } from '@myriad-you/figure-player/workbench'
export { appendPoseCorrectionPatch, clampPoseCorrectionPatch, countPoseCorrectionChanges, nearestPoseCorrectionRegion, newPoseCorrectionPatch, POSE_CORRECTION_REGIONS, poseCorrectionCorner, poseCorrectionPreviewDriver, poseCorrectionRegionPoint, poseCorrectionTransitionDriver } from '@myriad-you/figure-player/workbench'
