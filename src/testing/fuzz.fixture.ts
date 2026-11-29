// Changes to a manifest a server, a bug or an attacker could make, for fuzzing what reads one.

type Path = Array<string | number>

/** What was done to a manifest, said so a failing seed can be read without replaying it. */
export interface Mutation {
  path: Path
  what: string
}

export const LONG_TEXT = 'x'.repeat(100_000)
/** Values no field means: the wrong kinds, the edges of numbers, text that stands for something elsewhere. */
export const BAD_VALUES: readonly unknown[] = [
  null, undefined, true, false, -1, 0, 1e-320, 0.5, 2.5, 99_999, 1e308, -1e308, Number.NaN, Infinity, -Infinity, -0,
  '', ' ', '0', 'NaN', 'Infinity', LONG_TEXT, '\u0000', 'constructor', '__proto__', 'toString', 'hasOwnProperty',
  [], {}, [null], [[]], { toString: null, valueOf: null }, { length: 1e9 }, { x: 'NaN', y: null },
]
/** Addresses that are not the site's own picture, however they are spelled. */
export const BAD_URLS: readonly string[] = [
  '../atlas.png', '../../etc/passwd', '/api/../../etc/passwd', '/api/%2e%2e/%2E%2e/admin', '/api/..%2f..%2fadmin', '/api/..\\admin', '/a/%5c..%5cb',
  'https://elsewhere.example/a.png', 'http://elsewhere.example/a.png', '//elsewhere.example/a.png', '/\\elsewhere.example/a.png', '\\\\elsewhere.example\\a',
  '/\t/elsewhere.example/a.png', '/\n/elsewhere.example', ' //elsewhere.example', '\u0000//elsewhere.example', 'ht\ntps://elsewhere.example/a.png',
  'javascript:alert(1)', 'java\tscript:alert(1)', 'data:image/svg+xml,<svg onload=alert(1)>', 'data:image/png;base64,AAAA', 'file:///etc/passwd', 'ftp://elsewhere.example/a',
  '/%zz', '/%', '/%c0%ae%c0%ae/admin', 'atlas.png', `/${LONG_TEXT}`,
]

/** One to four changes to a manifest (or a part of one), in place. */
export function mutate(root: unknown, random: () => number): Mutation[] {
  const count = 1 + Math.floor(random() * 4)
  const done: Mutation[] = []
  for (let i = 0; i < count; i += 1) {
    const path = pickPath(root, random)
    if (path.length > 0) done.push({ path, what: mutateAt(root, path, random) })
  }
  return done
}

/** A number or two of a manifest (or a part of one) changed for others a field may be given: its ends, mostly. In place. */
export function mutateNumbers(root: unknown, random: () => number): Mutation[] {
  const count = random() < 0.7 ? 1 : 2
  const done: Mutation[] = []
  while (done.length < count) {
    const path = pickPath(root, random, 0)
    const holder = path.slice(0, -1).reduce<unknown>((at, step) => (at as Record<string | number, unknown>)[step], root) as Record<string | number, unknown>
    const key = path[path.length - 1]
    const held = holder[key]
    // A version is one number or the package is refused: nothing to play.
    if (typeof held !== 'number' || key === 'version') continue
    const others = [0, 0, 1e-3, 1, -1, 255, 8192, 16_384, -16_384, 1e308, -held, held * 0.01, held * 0.5, held * 2, held * 20, held + 1, held + (random() - 0.5) * 400]
    const value = others[Math.floor(random() * others.length)]
    if (value === held) continue
    holder[key] = value
    done.push({ path, what: `${held} → ${value}` })
  }
  return done
}

/**
 * Walks down from the root, stopping sooner or later: every block of a manifest is reached about as often as any
 * other, however many numbers another one holds.
 */
function pickPath(root: unknown, random: () => number, stop = 0.12): Path {
  const path: Path = []
  let at = root
  while (at !== null && typeof at === 'object') {
    const keys = Array.isArray(at) ? Array.from(at.keys()) : Object.keys(at)
    if (keys.length === 0) break
    const key = keys[Math.floor(random() * keys.length)]
    path.push(key)
    at = (at as Record<string | number, unknown>)[key]
    if (random() < stop) break
  }
  return path
}

function mutateAt(root: unknown, path: Path, random: () => number): string {
  const key = path[path.length - 1]
  const holder = path.slice(0, -1).reduce<unknown>((at, step) => (at as Record<string | number, unknown>)[step], root) as Record<string | number, unknown>
  const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)]
  // Own, whatever its name: `__proto__` assigned would be taken for the prototype, as JSON.parse does not.
  const set = (name: string | number, value: unknown) =>
    Object.defineProperty(holder, name, { value, configurable: true, enumerable: true, writable: true })
  const held = holder[key]
  const roll = random()
  if (roll < 0.15) {
    // A list's item goes, or only leaves its place empty.
    if (Array.isArray(holder) && random() < 0.5) holder.splice(Number(key), 1)
    else delete holder[key]
    return 'removed'
  }
  if (roll < 0.25 && Array.isArray(held)) {
    const copies = pick([2, 8, 200, 70_000])
    const item: unknown = held.length > 0 ? pick(held) : 0
    for (let i = 0; i < copies; i += 1) held.push(item)
    return `grown by ${copies}`
  }
  if (roll < 0.35 && typeof held === 'number') {
    const factor = pick([-1, 0, 1e-9, 1e3, 1e9, 1e300])
    set(key, held * factor)
    return `× ${factor}`
  }
  if (roll < 0.5 && typeof held === 'string') {
    const url = pick(BAD_URLS)
    set(key, url)
    return `address ${JSON.stringify(url.slice(0, 60))}`
  }
  if (roll < 0.58) {
    const name = pick(['__proto__', 'constructor', 'toString', 'extra', LONG_TEXT.slice(0, 2000)])
    if (!Array.isArray(holder)) {
      set(name, held)
      return `copied to key ${name.slice(0, 20)}`
    }
  }
  if (roll < 0.66) {
    // Another field's value in its place: the right kind of thing, the wrong one.
    const from = pickPath(root, random)
    const other = from.reduce<unknown>((at, step) => (at as Record<string | number, unknown>)[step], root)
    if (JSON.stringify(other)?.length < 20_000) {
      set(key, structuredClone(other))
      return `taken from ${from.join('.')}`
    }
  }
  const value = pick(BAD_VALUES)
  set(key, structuredClone(value))
  return `= ${typeof value === 'string' ? JSON.stringify(value.slice(0, 40)) : typeof value === 'object' ? JSON.stringify(value) : String(value)}`
}
