// This package's import boundaries (the rules are in scripts/importBoundaries.mjs, which says what each means).
// All of src/ is the mechanism: its entries are src/public/, its plain direction and the rig-tool stand-ins are
// src/defaultDirection/ (the defaults), and the interfaces a direction is made of are src/figureDirection.ts.
//
//   node scripts/boundaries.mjs           a self-test on a made-up package with one break of each kind, then this
//                                         package; exit 1 on any import that crosses a boundary
//   node scripts/boundaries.mjs --edges   also count the imports between kinds of module
import path from 'node:path'
import process from 'node:process'
import { runBoundaries } from './importBoundaries.mjs'

const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')

const RULES = {
  publicEntries: ['src/public/'],
  fixtureEntries: ['src/public/testingNode.ts'],
  defaults: ['src/defaultDirection/'],
  directionInterfaces: 'src/figureDirection.ts',
  testDirectories: ['src/golden/'],
  sourceDirectories: ['src/'],
}

/** A made-up package with one break of each kind: each must be reported, and nothing else. */
const SELF_TEST = {
  files: {
    'package.json': JSON.stringify({ exports: { '.': './src/public/index.ts', './testing/node': './src/public/testingNode.ts' } }),
    'tsconfig.json': JSON.stringify({ compilerOptions: { module: 'esnext', moduleResolution: 'bundler', allowImportingTsExtensions: true, noEmit: true, target: 'es2022' }, include: ['src/**/*'] }),
    'src/figureDirection.ts': `export interface PlayerDirection { createIdlePicker: () => IdlePicker }\nexport interface IdlePicker { pick: () => number }\n`,
    'src/defaultDirection/d.ts': `import type { IdlePicker } from '../figureDirection'\nexport class Fixed implements IdlePicker { pick() { return 1 } }\nexport const D = { createIdlePicker: () => new Fixed() }\nexport const s = () => new Error('rigToolsAbsent')\n`,
    'src/public/index.ts': `export { m } from '../mech/m'\nexport { D } from '../defaultDirection/d'\nexport { f } from '../mech/f.fixture'\n`,
    'src/public/testingNode.ts': `export { f } from '../mech/f.fixture'\nexport { m } from './index'\n`,
    'src/golden/run.ts': `import { D } from '../defaultDirection/d'\nimport { f } from '../mech/f.fixture'\nexport const g = [D, f]\n`,
    'src/mech/m.ts': `export const m = 1\n`,
    'src/mech/f.fixture.ts': `import { m } from './m'\nexport const f = m\n`,
    'src/mech/own.test.ts': `import { m } from './m'\nimport { f } from './f.fixture'\nimport { D } from '../public/index'\nexport const t = [m, f, D]\n`,
    'src/mech/usesDefault.ts': `import { D } from '../defaultDirection/d'\nexport const x = D\n`,
    'src/mech/entry.ts': `import { m } from '../public/index'\nexport const e = m\n`,
    'src/mech/usesFixture.ts': `import { f } from './f.fixture'\nexport const u = f\n`,
    'src/mech/typeImport.ts': `import type { D } from '../defaultDirection/d'\nexport type T = typeof D\n`,
    'src/mech/importType.ts': `export type T = typeof import('../defaultDirection/d').D\n`,
    'src/mech/template.ts': 'export const t = import(`../defaultDirection/d`)\n',
    'src/mech/raw.ts': `import text from './m.ts?raw'\nexport const t = text\n`,
    'src/mech/computed.ts': `const where = './m'\nexport const c = import(where)\n`,
    'src/mech/asset.ts': `export const w = new URL('../defaultDirection/d.ts', import.meta.url)\nexport const ok = new URL('./m.ts', import.meta.url)\n`,
    'src/mech/urlFromVariable.ts': `const base = import.meta.url\nexport const u = new URL('../defaultDirection/d.ts', base)\n`,
    'src/mech/referencePath.ts': `/// <reference path="../defaultDirection/d.ts" />\nexport {}\n`,
    'src/mech/plain.js': `export { D } from '../defaultDirection/d'\n`,
    'src/mech/required.ts': `import { createRequire } from 'node:module'\nexport const r = createRequire(import.meta.url)('../defaultDirection/d')\n`,
    'src/mech/heldRequire.ts': `import { createRequire } from 'node:module'\nconst req = createRequire(import.meta.url)\nexport const r = req('../defaultDirection/d')\n`,
    'src/mech/aliasedRequire.ts': `import { createRequire as cr } from 'node:module'\nconst load = cr(import.meta.url)\nexport const r = load('../defaultDirection/d')\n`,
    'src/mech/namespaceRequire.ts': `import * as nodeModule from 'node:module'\nexport const r = nodeModule.createRequire(import.meta.url)('../defaultDirection/d')\n`,
    'src/mech/requireResolve.ts': `export const r = require.resolve('../defaultDirection/d')\n`,
    'src/mech/metaResolve.ts': `export const r = import.meta.resolve('../defaultDirection/d')\n`,
    'src/mech/requireComputed.ts': `const where = './m'\nexport const r = require(where)\n`,
    'src/mech/picker.ts': `import type { IdlePicker } from '../figureDirection'\nexport class Picks implements IdlePicker { pick() { return 1 } }\n`,
    'src/mech/declared.ts': `import type { PlayerDirection } from '../figureDirection'\nexport const made: PlayerDirection = { createIdlePicker: () => ({ pick: () => 2 }) }\n`,
    'src/mech/given.ts': `import type { IdlePicker } from '../figureDirection'\nexport const p = { pick: () => 3 } satisfies IdlePicker\n`,
    'src/mech/shaped.ts': `export const picker = { pick: () => 1, label: 'p' }\nexport class Picks { pick() { return 2 } }\n`,
    'src/mech/wholeDirection.ts': `export const made = { createIdlePicker: () => ({ pick: () => 3 }) }\n`,
    'src/mech/standIn.ts': `export const s = () => new Error('rigToolsAbsent')\n`,
    'src/mech/templateStandIn.ts': 'export const s = () => new Error(`rigToolsAbsent`)\n',
    'src/mech/notAPicker.ts': `export const p = { pick: 'one' }\nexport const q = { choose: () => 1 }\n`,
  },
  expected: [
    'src/public/index.ts:3: public entry imports a test file',
    'src/mech/usesDefault.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/entry.ts:1: mechanism imports an entry; only entries put the parts together',
    'src/mech/usesFixture.ts:1: mechanism imports a test file',
    'src/mech/typeImport.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/importType.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/template.ts:1: mechanism imports the defaults; it takes a direction instead',
    `src/mech/raw.ts:1: './m.ts?raw' resolves to no file`,
    'src/mech/computed.ts:2: import() of a specifier that is not a literal',
    'src/mech/asset.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/urlFromVariable.ts:2: mechanism imports the defaults; it takes a direction instead',
    'src/mech/referencePath.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/plain.js:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/required.ts:2: mechanism imports the defaults; it takes a direction instead',
    'src/mech/heldRequire.ts:3: mechanism imports the defaults; it takes a direction instead',
    'src/mech/aliasedRequire.ts:3: mechanism imports the defaults; it takes a direction instead',
    'src/mech/namespaceRequire.ts:2: mechanism imports the defaults; it takes a direction instead',
    'src/mech/requireResolve.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/metaResolve.ts:1: mechanism imports the defaults; it takes a direction instead',
    'src/mech/requireComputed.ts:2: require() or resolve() of a specifier that is not a literal',
    'src/mech/picker.ts:2: a class implementing IdlePicker outside src/defaultDirection/',
    'src/mech/declared.ts:2: a value declared as PlayerDirection outside src/defaultDirection/',
    'src/mech/given.ts:2: a value given as IdlePicker outside src/defaultDirection/',
    'src/mech/shaped.ts:1: a value shaped as IdlePicker outside src/defaultDirection/',
    'src/mech/shaped.ts:2: a class shaped as IdlePicker outside src/defaultDirection/',
    'src/mech/wholeDirection.ts:1: a value shaped as PlayerDirection outside src/defaultDirection/',
    'src/mech/standIn.ts:1: a rig-tool stand-in outside src/defaultDirection/',
    'src/mech/templateStandIn.ts:1: a rig-tool stand-in outside src/defaultDirection/',
  ],
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  runBoundaries(here, RULES, SELF_TEST)
}
