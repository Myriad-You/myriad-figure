import type { PerformanceCue, PerformanceDirective } from '@myriad-you/figure-player/contract'
import type { BehaviorPlan } from '../motion/behavior'
import assert from 'node:assert/strict'
import test from 'node:test'
import { BehaviorScheduler } from '../motion/behaviorScheduler'
import { mergeBehaviorPlans } from '../motion/humanPerformanceRuntime'
import { compilePerformanceBehaviorPlan } from '../motion/performanceBehaviorPlan'
import { realizeAnime25DBehaviorPlan } from './behaviorRealizer'
import { cueVisualEnvelope } from './performanceMotion'
import { poseResponseScale } from './poseResponse'

const directive: PerformanceDirective = {
  phase: 'delivery',
  moodRevision: 2,
  motionStyle: 'even',
  plan: {
    cues: [
      {
        intent: 'emphasize',
        atMs: 200,
        intensity: 1.1,
        tempo: 1.2,
        fadeInMs: 100,
        fadeOutMs: 180,
        interrupt: 'queue',
      },
    ],
  },
}

test('a performance behavior realizes as a unit, not back into a cue', () => {
  const plan = compilePerformanceBehaviorPlan(directive, 1_000, 'plan-a')
  const realized = realizeAnime25DBehaviorPlan(plan, 900)
  assert.equal(realized.units.length, 1)
  const unit = realized.units[0]!
  assert.equal(unit.family, 'performance')
  assert.equal(unit.form, 'emphasize')
  const behavior = plan.behaviors[0]!
  const at = (id: string): number =>
    plan.pegs.find((peg) => peg.id === id)!.atMs
  assert.equal(unit.timing.startMs, at(behavior.timing.start))
  assert.equal(unit.timing.strokePeakMs, at(behavior.timing.strokePeak))
  assert.equal(unit.timing.strokeEndMs, at(behavior.timing.strokeEnd))
  assert.equal(unit.timing.relaxMs, at(behavior.timing.relax!))
  assert.equal(unit.timing.endMs, at(behavior.timing.end!))
  assert.deepEqual(realized.reports, [
    {
      behaviorId: 'plan-a:cue-emphasize-0',
      result: 'accepted',
      atMs: 900,
    },
  ])
})

test('unsupported forms are rejected per behavior while supported peers survive', () => {
  const supported = compilePerformanceBehaviorPlan(directive, 0, 'plan-b')
  const plan: BehaviorPlan = {
    ...supported,
    behaviors: [
      ...supported.behaviors,
      {
        ...supported.behaviors[0]!,
        id: 'plan-b:unsupported',
        // A family this realizer does not know, as a plan from a newer page could carry.
        form: { family: 'future-locomotion', id: 'step-left' } as unknown as BehaviorPlan['behaviors'][number]['form'],
      },
    ],
  }
  const realized = realizeAnime25DBehaviorPlan(plan, 10)
  assert.equal(realized.units.length, 1)
  assert.equal(realized.reports[1]?.behaviorId, 'plan-b:unsupported')
  assert.equal(realized.reports[1]?.result, 'rejected')
  assert.equal(realized.reports[1]?.reason, 'unsupported-form')
})

test('missing canonical timing pegs are rejected instead of approximated', () => {
  const plan = compilePerformanceBehaviorPlan(directive, 0, 'invalid')
  plan.pegs = plan.pegs.filter(
    (peg) => peg.id !== plan.behaviors[0]!.timing.strokeStart,
  )
  const realized = realizeAnime25DBehaviorPlan(plan, 10)
  assert.equal(realized.units.length, 0)
  assert.equal(realized.reports[0]?.result, 'rejected')
  assert.equal(realized.reports[0]?.reason, 'invalid-timing')
})

test('a scheduled cue carries the resolved hold span instead of a tempo guess', () => {
  const scheduled: PerformanceCue = {
    intent: 'greet',
    atMs: 0,
    intensity: 1,
    tempo: 1.6,
    fadeInMs: 120,
    holdMs: 900,
    fadeOutMs: 200,
    interrupt: 'replace',
  }
  const { holdMs: _dropped, ...unscheduled } = scheduled
  assert.equal(cueVisualEnvelope(scheduled).hold, 0.9)
  assert.equal(
    Math.round(cueVisualEnvelope(unscheduled).hold * 100) / 100,
    0.45,
  )
})

test('a behavior interrupted mid-stroke still realizes as a retreating unit', () => {
  const plan = compilePerformanceBehaviorPlan(directive, 1_000, 'plan-a')
  const scheduler = new BehaviorScheduler()
  scheduler.replace(plan, 1_000)
  const behaviorId = plan.behaviors[0]!.id
  const peakAt = plan.pegs.find(
    (peg) => peg.id === `${behaviorId}:stroke-peak`,
  )!.atMs
  const strokeEndAt = plan.pegs.find(
    (peg) => peg.id === `${behaviorId}:stroke-end`,
  )!.atMs
  const midStroke = Math.floor((peakAt + strokeEndAt) / 2)
  assert.ok(midStroke > peakAt && midStroke < strokeEndAt)
  scheduler.tick(midStroke)
  assert.equal(scheduler.snapshots(midStroke)[0]?.phase, 'committed')
  scheduler.interrupt(behaviorId, midStroke)

  // The retreat only exists if the adapter can still read the timing.
  const snapshot = scheduler.snapshots(midStroke)[0]!
  const retreating: BehaviorPlan = {
    ...plan,
    pegs: [
      ...plan.pegs,
      { id: 'retreat:relax', atMs: snapshot.relaxAtMs!, revision: 0 },
      { id: 'retreat:end', atMs: snapshot.endsAtMs!, revision: 0 },
    ],
    behaviors: [
      {
        ...plan.behaviors[0]!,
        timing: {
          ...plan.behaviors[0]!.timing,
          strokeEnd: 'retreat:relax',
          relax: 'retreat:relax',
          end: 'retreat:end',
        },
      },
    ],
  }
  const realized = realizeAnime25DBehaviorPlan(retreating, midStroke)
  assert.equal(realized.reports[0]?.result, 'accepted')
  assert.equal(realized.units.length, 1)
})

test('motion style survives all the way to the pose response, not just to size', () => {
  const scaleFor = (style: 'restrained' | 'even' | 'open'): number => {
    const compiled = compilePerformanceBehaviorPlan(directive, 1_000, 'plan-a')
    const merged = mergeBehaviorPlans([compiled], 1_000, style)!
    const realized = realizeAnime25DBehaviorPlan(merged, 1_000)
    return poseResponseScale(realized.units[0]!.quality)
  }
  assert.ok(scaleFor('open') > scaleFor('even'))
  assert.ok(scaleFor('even') > scaleFor('restrained'))
})
