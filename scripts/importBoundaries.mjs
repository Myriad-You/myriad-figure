// The import boundaries of a package built on the figure's mechanism, checked on the imports the TypeScript program
// resolves. A package names its rules (`scripts/boundaries.mjs`) and runs `runBoundaries(rules, selfTest)`.
//
//   mechanism       carries out a performance once it is decided: plays the rig, drives it, schedules what was
//                   asked. Its entries are `publicEntries`. Its own plain direction and the rig-tool stand-ins, which
//                   those entries wire in when no other is given, are the defaults (`defaults`).
//   other parts     what a package adds on the mechanism (`parts`), each reaching the mechanism only through its
//                   entries; `mayImport` says which other parts each may import.
//
// The mechanism imports no other part, and none of the defaults except from its entries and the defaults themselves
// (its constructors take a direction). Nothing outside the defaults makes a direction: no mechanism module
// implements or declares one of the interfaces in `directionInterfaces`, builds a value or class that has the shape
// of one, or makes the stand-ins' error. A module of the mechanism is wired to the defaults when it reaches them,
// through entries, fixtures or anything else. Another part reaches the mechanism only through its entries, never by
// a relative path to a mechanism module, and never to a module wired to the defaults; of its tests, only those in
// `comparesWithDefaults` may. Only the package entries of a part in `entryParts` may import a package entry. Nothing
// but a test imports a test, a fixture or test support, except the entries that ship fixtures to tests
// (`fixtureEntries`). A test of the mechanism imports the mechanism only.
//
// Every module reference counts: imports, re-exports, `import type`, `import('…')` in types and in code; `require`,
// a name `createRequire(…)` was assigned to (`createRequire` under any local name, or from a namespace of
// `node:module`), `createRequire(…)(…)`, `require.resolve` and `import.meta.resolve` (a specifier that is not a
// literal fails); `new URL('./…', base)` with any base (workers and assets); and `/// <reference path>`. JavaScript
// files and tests count as well as TypeScript. A relative specifier that resolves to no file fails (`?raw` and the
// like included).
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

const ts = createRequire(import.meta.url)('typescript')
const TEST_FILE = /\.(?:test|test-support|fixture|spec)\.[cm]?[jt]sx?$/
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.jsx']
const NODE_MODULE = new Set(['node:module', 'module'])

/** The rules' optional fields, filled in. */
function complete(rules) {
  return { parts: {}, mayImport: {}, entryParts: [], comparesWithDefaults: [], testDirectories: [], sourceDirectories: ['src/'], ...rules }
}

function within(relative, places) {
  return places.some(place => (place.endsWith('/') ? relative.startsWith(place) : relative === place))
}

export function checkBoundaries(root, given) {
  const rules = complete(given)
  const relativeOf = file => path.relative(root, file).split(path.sep).join('/')
  const partOf = (file) => {
    const relative = relativeOf(file)
    for (const [part, places] of Object.entries(rules.parts)) {
      if (within(relative, places)) return part
    }
    return 'mechanism'
  }
  const isTest = file => TEST_FILE.test(file) || within(relativeOf(file), rules.testDirectories)
  const inSource = file => within(relativeOf(file), rules.sourceDirectories)
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const entries = new Set(Object.values(pkg.exports).map(file => path.resolve(root, file)))
  const isPublicEntry = file => within(relativeOf(file), rules.publicEntries)
  const isEntry = file => entries.has(file) || isPublicEntry(file)
  const kindOf = file => (isTest(file) ? `${partOf(file)} test` : isPublicEntry(file) ? 'public entry' : entries.has(file) ? 'entry' : partOf(file))

  const config = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
    },
  })
  // The tests too, which the typecheck leaves out, and JavaScript files.
  const more = rules.sourceDirectories.flatMap(dir => ts.sys.readDirectory(path.join(root, dir), SOURCE_EXTENSIONS, ['**/node_modules/**']))
    .filter(file => TEST_FILE.test(file) || !/\.tsx?$/.test(file))
  const program = ts.createProgram({ rootNames: [...new Set([...config.fileNames, ...more])], options: { ...config.options, allowJs: true } })
  const isDefault = file => within(relativeOf(file), rules.defaults)

  const violations = []
  const edges = new Map()
  const links = []
  let modules = 0
  for (const source of program.getSourceFiles()) {
    const from = path.resolve(source.fileName)
    if (!inSource(from)) continue
    modules += 1
    const where = node => `${relativeOf(from)}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`
    for (const reference of references(source)) {
      if (reference.problem) {
        violations.push(`${where(reference.node)}: ${reference.problem}`)
        continue
      }
      const to = resolve(reference, from, config.options)
      if (to === undefined) continue
      if (to === null) {
        violations.push(`${where(reference.node)}: '${reference.text}' resolves to no file`)
        continue
      }
      if (!inSource(to)) continue
      const key = `${kindOf(from)} -> ${kindOf(to)}`
      edges.set(key, (edges.get(key) ?? 0) + 1)
      links.push({ from, to, at: where(reference.node) })
    }
  }
  // A module of the mechanism (an entry, a fixture, a test) is wired to the defaults when it reaches them, directly
  // or through other modules of the mechanism.
  const wired = new Set()
  for (const { from, to } of links) {
    if (isDefault(to)) wired.add(to)
    if (isDefault(from)) wired.add(from)
  }
  for (let grew = true; grew;) {
    grew = false
    for (const { from, to } of links) {
      if (partOf(from) !== 'mechanism' || wired.has(from)) continue
      if (wired.has(to)) {
        wired.add(from)
        grew = true
      }
    }
  }
  // What makes a direction, found anywhere in the mechanism but the defaults.
  const direction = directionTypes(program, path.join(root, rules.directionInterfaces))
  for (const source of program.getSourceFiles()) {
    const file = path.resolve(source.fileName)
    if (!inSource(file) || isTest(file) || partOf(file) !== 'mechanism' || isDefault(file)) continue
    if (relativeOf(file) === rules.directionInterfaces) continue
    for (const found of defaultsMade(program.getTypeChecker(), source, direction)) {
      violations.push(`${relativeOf(file)}:${source.getLineAndCharacterOfPosition(found.node.getStart(source)).line + 1}: ${found.what} outside ${rules.defaults.join(', ')}`)
    }
  }
  for (const { from, to, at } of links) {
    const broken = breach(from, to)
    if (broken) violations.push(`${at}: ${broken} (${relativeOf(to)})`)
  }
  return { violations, edges, modules }

  function breach(from, to) {
    const fromPart = partOf(from)
    const toPart = partOf(to)
    const other = part => part !== 'mechanism'
    if (isTest(from)) {
      if (!other(fromPart)) return other(toPart) ? `a test of the mechanism imports ${toPart}` : null
      if (other(toPart)) return null
      if (wired.has(to) && !within(relativeOf(from), rules.comparesWithDefaults)) return `a test of ${fromPart} imports ${isPublicEntry(to) ? 'a public entry' : 'a module'} wired to the defaults`
      if (isPublicEntry(to)) return null
      return `a test of ${fromPart} imports a mechanism ${isTest(to) ? 'fixture' : 'module'}; only through a public entry`
    }
    if (isTest(to) && !within(relativeOf(from), rules.fixtureEntries)) return `${kindOf(from)} imports a test file`
    if (isPublicEntry(from)) {
      return toPart === 'mechanism' && (!isEntry(to) || isPublicEntry(to)) ? null : `a public entry imports ${kindOf(to)}`
    }
    if (isTest(to)) return null
    if (!other(fromPart)) {
      if (isEntry(to)) return `mechanism imports an entry; only entries put the parts together`
      if (other(toPart)) return `mechanism imports ${toPart}`
      if (isDefault(to) && !isDefault(from)) return `mechanism imports the defaults; it takes a direction instead`
      return null
    }
    if (wired.has(to)) return `${fromPart} imports ${isPublicEntry(to) ? 'a public entry' : 'a module'} wired to the defaults`
    if (isPublicEntry(to)) return null
    if (toPart === 'mechanism') return `${fromPart} imports a mechanism module; only through a public entry`
    if (entries.has(to) && !rules.entryParts.includes(fromPart)) return `${fromPart} imports an entry; only entries put the parts together`
    return toPart === fromPart || (rules.mayImport[fromPart] ?? []).includes(toPart) ? null : `${fromPart} imports ${toPart}`
  }
}

/** Every module a file names, with the node that names it. */
function references(source) {
  const found = []
  const literal = node => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
  // The local names of createRequire, the namespaces it can be read from, and the names that hold what it gives.
  const creators = new Set(['createRequire'])
  const namespaces = new Set()
  const requires = new Set(['require'])
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !literal(statement.moduleSpecifier) || !NODE_MODULE.has(statement.moduleSpecifier.text)) continue
    const clause = statement.importClause
    if (!clause) continue
    if (clause.name) namespaces.add(clause.name.text)
    const bindings = clause.namedBindings
    if (bindings && ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text)
    if (bindings && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        if ((element.propertyName ?? element.name).text === 'createRequire') creators.add(element.name.text)
      }
    }
  }
  const isCreator = callee => (ts.isIdentifier(callee) && creators.has(callee.text))
    || (ts.isPropertyAccessExpression(callee) && callee.name.text === 'createRequire' && ts.isIdentifier(callee.expression) && namespaces.has(callee.expression.text))
  const collect = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isCallExpression(node.initializer) && isCreator(node.initializer.expression)) {
      requires.add(node.name.text)
    }
    ts.forEachChild(node, collect)
  }
  collect(source)
  const requireLike = (callee) => {
    if (ts.isIdentifier(callee)) return requires.has(callee.text)
    // require.resolve(…), and the same on a name createRequire gave
    if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'resolve' && ts.isIdentifier(callee.expression)) return requires.has(callee.expression.text)
    // import.meta.resolve(…)
    if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'resolve' && ts.isMetaProperty(callee.expression)) return true
    return ts.isCallExpression(callee) && isCreator(callee.expression)
  }
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && literal(node.moduleSpecifier)) {
      found.push({ node: node.moduleSpecifier, text: node.moduleSpecifier.text })
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && literal(node.argument.literal)) {
      found.push({ node: node.argument.literal, text: node.argument.literal.text })
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [argument] = node.arguments
      if (argument && literal(argument)) found.push({ node: argument, text: argument.text })
      else found.push({ node, problem: 'import() of a specifier that is not a literal' })
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'URL') {
      // A relative path with any base: import.meta.url, or a variable that may well hold it.
      const [first, second] = node.arguments ?? []
      if (first && literal(first) && second && first.text.startsWith('.')) found.push({ node: first, text: first.text, asset: true })
    } else if (ts.isCallExpression(node) && requireLike(node.expression)) {
      const [argument] = node.arguments
      if (argument && literal(argument)) found.push({ node: argument, text: argument.text })
      else found.push({ node, problem: 'require() or resolve() of a specifier that is not a literal' })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  for (const reference of source.referencedFiles) {
    found.push({ node: { getStart: () => reference.pos }, text: reference.fileName.startsWith('.') ? reference.fileName : `./${reference.fileName}`, asset: true })
  }
  return found
}

/**
 * The types a direction is made of, read from `file`: the interfaces named `…Direction` there, and what each of their
 * members makes or is; by name, and as types to compare shapes with.
 */
function directionTypes(program, file) {
  const checker = program.getTypeChecker()
  const source = program.getSourceFile(file)
  const names = new Set()
  const types = []
  if (!source) return { names, types }
  const add = (name, type) => {
    if (names.has(name)) return
    names.add(name)
    if (type.getProperties().some(property => !(property.flags & ts.SymbolFlags.Optional))) types.push({ name, type })
  }
  for (const part of source.statements.filter(statement => ts.isInterfaceDeclaration(statement) && statement.name.text.endsWith('Direction'))) {
    add(part.name.text, checker.getTypeAtLocation(part.name))
    for (const member of part.members) {
      if (!ts.isPropertySignature(member) || !member.type) continue
      const made = ts.isFunctionTypeNode(member.type) ? member.type.type : member.type
      if (made && ts.isTypeReferenceNode(made) && ts.isIdentifier(made.typeName)) add(made.typeName.text, checker.getTypeFromTypeNode(made))
    }
  }
  return { names, types }
}

/** Where `source` makes part of a direction, or a rig-tool stand-in. */
function defaultsMade(checker, source, direction) {
  const found = []
  const literal = node => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
  const named = type => type && ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && direction.names.has(type.typeName.text)
  // A value or class with the shape of a direction's part, however it is (or is not) annotated: every member the part
  // requires, each assignable to it (member by member, so that a literal with more members than the part still counts).
  const fits = (type, wanted) => wanted.getProperties().every((member) => {
    if (member.flags & ts.SymbolFlags.Optional) return true
    const own = type.getProperty(member.name)
    return own !== undefined && checker.isTypeAssignableTo(checker.getTypeOfSymbol(own), checker.getTypeOfSymbol(member))
  })
  const shaped = type => direction.types.find(({ type: wanted }) => fits(type, wanted))?.name
  const visit = (node) => {
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      let declared = false
      for (const clause of node.heritageClauses ?? []) {
        if (clause.token !== ts.SyntaxKind.ImplementsKeyword) continue
        for (const type of clause.types) {
          if (ts.isIdentifier(type.expression) && direction.names.has(type.expression.text)) {
            found.push({ node: type, what: `a class implementing ${type.expression.text}` })
            declared = true
          }
        }
      }
      const symbol = node.name && checker.getSymbolAtLocation(node.name)
      const as = !declared && symbol && shaped(checker.getDeclaredTypeOfSymbol(symbol))
      if (as) found.push({ node: node.name, what: `a class shaped as ${as}` })
    } else if (ts.isVariableDeclaration(node) && named(node.type)) {
      found.push({ node, what: `a value declared as ${node.type.typeName.text}` })
      ts.forEachChild(node.name, visit)
      return
    } else if ((ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) && named(node.type)) {
      found.push({ node, what: `a value given as ${node.type.typeName.text}` })
      ts.forEachChild(node.expression, visit)
      return
    } else if (ts.isObjectLiteralExpression(node)) {
      const as = shaped(checker.getTypeAtLocation(node))
      if (as) {
        found.push({ node, what: `a value shaped as ${as}` })
        return
      }
    } else if ((ts.isNewExpression(node) || ts.isCallExpression(node)) && node.arguments?.some(argument => literal(argument) && argument.text === 'rigToolsAbsent')) {
      found.push({ node, what: 'a rig-tool stand-in' })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

/** The file a reference names; undefined for a package outside this one, null for a relative one that is missing. */
function resolve(reference, from, options) {
  const relative = reference.text.startsWith('.') || reference.text.startsWith('/')
  if (reference.asset) {
    if (!relative) return undefined
    const file = path.resolve(path.dirname(from), reference.text)
    return fs.existsSync(file) ? file : null
  }
  const resolved = ts.resolveModuleName(reference.text, from, options, ts.sys).resolvedModule
  if (!resolved) return relative ? null : undefined
  if (resolved.isExternalLibraryImport) return undefined
  return path.resolve(resolved.resolvedFileName)
}

/**
 * A made-up package (`files`, by path from its root) checked under `rules`: exactly the `expected` violations must be
 * reported. Returns how many there were.
 */
export function selfTest(files, expected, rules) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'figure-boundaries-'))
  try {
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
      fs.writeFileSync(path.join(dir, name), text)
    }
    const found = checkBoundaries(dir, rules).violations.map(line => line.replace(/ \([^)]*\)$/, ''))
    const missing = expected.filter(line => !found.includes(line))
    const extra = found.filter(line => !expected.includes(line))
    if (missing.length > 0 || extra.length > 0) {
      throw new Error(`boundaries self-test: missed ${JSON.stringify(missing)}; reported besides ${JSON.stringify(extra)}`)
    }
    return expected.length
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * The command: the self-test, then the package at `root`; exit 1 on any import that crosses a boundary.
 * `--edges` also counts the imports between parts.
 */
export function runBoundaries(root, rules, test) {
  const caught = selfTest(test.files, test.expected, test.rules ?? rules)
  const { violations, edges, modules } = checkBoundaries(root, rules)
  if (process.argv.includes('--edges')) {
    for (const [key, count] of [...edges].toSorted()) console.log(`${key}: ${count}`)
  }
  if (violations.length > 0) {
    console.error(violations.join('\n'))
    console.error(`boundaries: ${violations.length} import(s) cross a boundary`)
    process.exit(1)
  }
  console.log(`boundaries: self-test caught all ${caught} kinds of break; ${modules} modules here, no import crosses a boundary`)
}
