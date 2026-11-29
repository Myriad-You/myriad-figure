// `./testing/node`: what tests of the figure run in Node with, here and in other packages: the golden runs (the
// whole figure on a stood-in clock, DOM and GPU, held to recorded hashes), the manifests they play, a seeded random
// source and manifest fuzzing. It reads files and imports node:test; a page or a browser test does not import it.

export { fakeCanvas, installFakeDom } from '../anime25drig/playerHarness.fixture'
export type { PlayerRun } from '../anime25drig/playerHarness.fixture'
export { goldenTests } from '../golden/golden.fixture'
export type { GoldenBuild, GoldenEvent, GoldenRecord, GoldenResult, GoldenScenario, GoldenStage } from '../golden/goldenRun.fixture'
export { goldenDivergence, runGoldenScenario, runGoldenScenarios } from '../golden/goldenRun.fixture'
export { GOLDEN_SCENARIOS } from '../golden/scenarios.fixture'
export { musicSignalAt } from '../singing/musicSignal.test-support'
export type { Mutation } from '../testing/fuzz.fixture'
export { BAD_URLS, BAD_VALUES, LONG_TEXT, mutate, mutateNumbers } from '../testing/fuzz.fixture'
export { fixtureManifest } from '../testing/manifests.fixture'
export { mulberry32 } from '../testing/random.fixture'
