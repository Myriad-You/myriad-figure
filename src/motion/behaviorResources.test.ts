import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PERFORMANCE_CUE_DEFINITIONS,
  performanceCueChannels,
} from '../anime25drig/performanceCueDefinitions'
import {
  resourceInGroup,
  resourcesConflict,
  resourcesForRigChannels,
  rigChannelsForResources,
} from './behaviorResources'

test('resource hierarchy permits independent limbs but conflicts with parents', () => {
  assert.equal(resourcesConflict('body.arm.left', 'body.arm.right'), false)
  assert.equal(resourcesConflict('body.arm', 'body.arm.left'), true)
  assert.equal(resourceInGroup('body.hand.left', 'body'), true)
  assert.equal(resourceInGroup('face.gaze', 'body'), false)
})

test('the rig channels are what this rig can drive, not leftover coarseness', () => {
  for (const limb of ['body.arm.left', 'body.arm.right', 'body.hand.left']) {
    assert.deepEqual(
      rigChannelsForResources([limb as Parameters<typeof rigChannelsForResources>[0][number]]),
      ['headBody'],
      limb,
    )
  }
})

test('coarse channel names remain a loss-aware compatibility projection', () => {
  assert.deepEqual(
    rigChannelsForResources(['face.expression', 'body.arm.left']),
    ['expression', 'headBody'],
  )
  assert.deepEqual(resourcesForRigChannels(['gaze', 'headBody']), [
    'face.gaze',
    'body.head',
    'body.torso',
    'body.arm.left',
    'body.arm.right',
  ])
})

test('coarse channels stay derived, never a second authored list', () => {
  for (const [intent, definition] of Object.entries(
    PERFORMANCE_CUE_DEFINITIONS,
  )) {
    assert.deepEqual(
      performanceCueChannels(intent as Parameters<typeof performanceCueChannels>[0]),
      rigChannelsForResources(definition.resources),
      intent,
    )
  }
})

test('every cue declares the fine-grained resources its pose actually writes', () => {
  for (const [intent, definition] of Object.entries(
    PERFORMANCE_CUE_DEFINITIONS,
  )) {
    const resources = new Set<string>(definition.resources)
    const expression = definition.expression(1, 1)
    const driver = definition.driver(1)

    if (expression.angleY || expression.angleZ) {
      assert.equal(resources.has('body.head'), true, `${intent}: head`)
    }
    if (driver.bodyLean) {
      assert.equal(resources.has('body.torso'), true, `${intent}: torso`)
    }
    if (driver.armY || driver.armPos) {
      assert.equal(resources.has('body.arm.left'), true, `${intent}: left arm`)
      assert.equal(
        resources.has('body.arm.right'),
        true,
        `${intent}: right arm`,
      )
    }
    if (driver.bust !== undefined) {
      assert.equal(resources.has('secondary.bust'), true, `${intent}: bust`)
    }
    if (expression.eyeX || expression.eyeY) {
      assert.equal(resources.has('face.gaze'), true, `${intent}: gaze`)
    }
  }
})

// That the director's list matches this one is checked where both are checked out: Myriad's
// frontend/src/features/merope/figureCore.test.ts.
test('no channel of the rig is a leg, a foot or locomotion', () => {
  const resources = resourcesForRigChannels(['mouth', 'expression', 'gaze', 'headBody'])
  assert.ok(resources.length > 0)
  for (const resource of resources) {
    assert.doesNotMatch(resource, /\.(?:legs?|foot|feet|locomotion)\b/, resource)
    assert.ok(resourceInGroup(resource, resource.split('.')[0] as 'face' | 'body' | 'secondary'), resource)
  }
})
