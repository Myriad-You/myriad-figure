import type { GoldenRecord } from './goldenRun.fixture'
import assert from 'node:assert/strict'
import test from 'node:test'
import { fixtureManifest } from '../testing/manifests.fixture'
import { goldenDivergence, runGoldenScenario } from './goldenRun.fixture'
import { PUBLIC_BUILD } from './publicBuild.fixture'
import { GOLDEN_SCENARIOS } from './scenarios.fixture'

const scenario = GOLDEN_SCENARIOS.find(item => item.name === 'preview')!

test('a run that parts from its record names the checkpoint, the fields that differ and the rig writes there', async () => {
  const run = await runGoldenScenario(fixtureManifest('bust'), scenario, PUBLIC_BUILD)
  assert.equal(goldenDivergence({ ...run }, run), null)

  // A record whose driver and rig writes parted at the second checkpoint, with one field recorded a step lower.
  const at = 1
  const field = Object.keys(run.trajectory[at]!.values)[0]!
  const record: GoldenRecord = {
    ...run,
    final: { ...run.final, driver: 'recorded', port: 'recorded' },
    trajectory: run.trajectory.map((point, index) => index < at
      ? point
      : { ...point, driver: `recorded-${index}`, port: `recorded-${index}`, values: index === at ? { ...point.values, [field]: point.values[field]! - 1 } : point.values }),
  }
  const message = goldenDivergence(record, run)!
  const checkpoint = run.trajectory[at]!
  assert.match(message, new RegExp(`^preview: driver, port differ; the driver from ${checkpoint.atMs} ms, the rig writes from ${checkpoint.atMs} ms`))
  assert.ok(message.includes(`at frame ${checkpoint.frame} (${checkpoint.atMs} ms): ${field} recorded ${checkpoint.values[field]! - 1}, run ${checkpoint.values[field]}`), message)
  assert.ok(message.includes(`before rounding ${run.detail[at]!.raw[field]}`), message)
  assert.ok(message.includes(`the rig writes of the second up to frame ${checkpoint.frame}`), message)
})

test('a record without driver values says so instead of naming fields', async () => {
  const run = await runGoldenScenario(fixtureManifest('bust'), scenario, PUBLIC_BUILD)
  const record: GoldenRecord = {
    ...run,
    final: { ...run.final, driver: 'recorded' },
    trajectory: run.trajectory.map(({ atMs, driver, port }) => ({ atMs, driver: `recorded-${driver}`, port })),
  }
  assert.match(goldenDivergence(record, run)!, /the record has no driver values to compare/)
})
