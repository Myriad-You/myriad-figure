import type { MeropeRigManifest } from '@myriad-you/figure-player/contract'
import type { GoldenBuild, GoldenRecord, GoldenResult } from './goldenRun.fixture'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import process from 'node:process'
import test from 'node:test'
import { goldenDivergence, runGoldenScenario } from './goldenRun.fixture'
import { GOLDEN_SCENARIOS } from './scenarios.fixture'

/**
 * Holds each named scenario, built by `build` and played on `manifest`, to its recorded hashes (`<hashes>/<scenario>.json`). `GOLDEN_UPDATE=1`
 * writes them from this run instead, for a change that is meant to move her; `GOLDEN_OUT=<dir>` also writes each
 * run there.
 */
export function goldenTests(names: readonly string[], { hashes, build, manifest, label = '' }: { hashes: URL, build: GoldenBuild, manifest: MeropeRigManifest, label?: string }): void {
  for (const name of names) {
    const scenario = GOLDEN_SCENARIOS.find(item => item.name === name)
    if (!scenario) throw new Error(`no golden scenario ${name}`)
    test(`golden: ${label}${name} plays as recorded`, async () => {
      const result = await runGoldenScenario(manifest, scenario, build)
      const file = new URL(`${name}.json`, hashes)
      const record = recordOf(result)
      if (process.env.GOLDEN_OUT) {
        fs.mkdirSync(process.env.GOLDEN_OUT, { recursive: true })
        fs.writeFileSync(`${process.env.GOLDEN_OUT}/${label.replaceAll(' ', '-')}${name}.json`, recordText(record))
      }
      if (process.env.GOLDEN_UPDATE === '1') {
        fs.mkdirSync(hashes, { recursive: true })
        fs.writeFileSync(file, recordText(record))
        return
      }
      const recorded = JSON.parse(fs.readFileSync(file, 'utf8')) as GoldenRecord
      assert.equal(goldenDivergence(recorded, result), null)
    })
  }
}

function recordOf(result: GoldenResult): GoldenRecord {
  return { frames: result.frames, final: result.final, trajectory: result.trajectory, observed: result.observed }
}

/** A record as JSON, each checkpoint on a line of its own. */
function recordText(record: GoldenRecord): string {
  const text = JSON.stringify({ ...record, trajectory: [] }, null, 2)
  // Spaced as the lint's JSON style wants it; the checkpoints hold no strings with braces, commas or colons.
  const line = (point: unknown) => JSON.stringify(point).replaceAll('{"', '{ "').replaceAll('}', ' }').replaceAll(',', ', ').replaceAll('":', '": ')
  const checkpoints = record.trajectory.map(point => `    ${line(point)}`).join(',\n')
  return `${text.replace('"trajectory": []', `"trajectory": [\n${checkpoints}\n  ]`)}\n`
}
