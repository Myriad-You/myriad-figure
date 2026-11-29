import { fixtureManifest } from '../testing/manifests.fixture'
import { goldenTests } from './golden.fixture'
import { PUBLIC_BUILD } from './publicBuild.fixture'
import { GOLDEN_SCENARIOS } from './scenarios.fixture'

// The mechanism with its own plain direction (DEFAULT_DIRECTION), built from the public entries as a page builds
// it, held to its own hashes.
goldenTests(GOLDEN_SCENARIOS.map(scenario => scenario.name), {
  hashes: new URL('./hashes/', import.meta.url),
  build: PUBLIC_BUILD,
  manifest: fixtureManifest('bust'),
  label: 'default direction, ',
})
