import type { PerformanceBaseline, PerformanceDirective } from '@myriad-you/figure-player/contract'

export interface RigBearing extends PerformanceBaseline {
  revision: number
}

export function bearingFromDirective(
  directive: PerformanceDirective,
): RigBearing | null {
  const baseline = directive.plan.baseline
  if (!baseline) return null
  return {
    ...baseline,
    revision: Math.max(0, Math.trunc(directive.moodRevision)),
  }
}
