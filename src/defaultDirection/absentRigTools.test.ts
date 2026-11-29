import assert from 'node:assert/strict'
import test from 'node:test'
import { FigureError } from '../errors'
import * as rig from '../public/rig'
import * as rigNode from '../public/rigNode'
import * as testing from '../public/testing'

const isAbsent = (tool: string) => (error: unknown) => error instanceof FigureError && error.code === 'rigToolsAbsent' && error.params.tool === tool

test('the rig tools a build without them names fail at once with rigToolsAbsent, saying which', async () => {
  await assert.rejects(rig.prepareRigPsdImport(new File([], 'a.psd'), { sourceMasterAssetId: 'x', apiUrl: '' }), isAbsent('prepareRigPsdImport'))
  await assert.rejects(rigNode.compileRigPsdInNode(new Uint8Array(1), { sourceMasterAssetId: 'x', sourceMaster: new Uint8Array(1) }), isAbsent('compileRigPsdInNode'))
  await assert.rejects(testing.prepareAnime25DRigPsd({ width: 1, height: 1 }, { sourceMasterAssetId: 'x' }), isAbsent('prepareAnime25DRigPsd'))
  assert.throws(() => rig.diagnoseRig({} as never), isAbsent('diagnoseRig'))
  assert.throws(() => testing.syntheticSeeThroughPsd(), isAbsent('syntheticSeeThroughPsd'))
  assert.throws(() => testing.analyzeAnime25DMouthProfile(), isAbsent('analyzeAnime25DMouthProfile'))
  assert.throws(() => testing.buildAnime25DPlayback({}), isAbsent('buildAnime25DPlayback'))
})

test('the rig vocabulary and checks are there all the same', () => {
  assert.equal(rig.isRigManifest({}), false)
  assert.ok(rig.AUTHORED_EXPRESSION_KINDS.length > 0)
  assert.ok(rig.ARM_VARIANT_GESTURES.length > 0)
})

test('keys attached to a decomposition file are kept with it, as in the full build', () => {
  const file = new Blob(['psd'])
  const keys = { canvas: [10, 20], keyforms: {} } as never
  assert.equal(testing.turnKeyformsFor(file), undefined)
  rig.attachTurnKeyforms(file, keys)
  assert.equal(testing.turnKeyformsFor(file), keys)
  assert.equal(testing.turnKeyformsFor(new Blob(['psd'])), undefined)
})
