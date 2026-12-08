import { resetCachedAtlasImagesForTests } from '@myriad-you/figure-player/internals'
import { mulberry32 } from '../testing/random.fixture'

/** What a run of the player in Node showed. */
export interface PlayerRun {
  /** The first number it gave the GPU that is not one. */
  nonFinite: string | null
  /** Of every float it gave the GPU (vertices and uniforms), in order: the same for two runs that drew the same. */
  drawn: number
}

const GL_SIZES = new Set(['MAX_TEXTURE_SIZE', 'MAX_VERTEX_ATTRIBS', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_SAMPLES'])

/** A canvas whose WebGL2 context counts every float it is given into `run`. */
export function fakeCanvas(run: PlayerRun) {
  const canvas = new (globalThis.HTMLCanvasElement as unknown as new () => Record<string, unknown>)()
  const gl = fakeGl(run, canvas)
  canvas.getContext = (kind: string) => (kind === 'webgl2' ? gl : null)
  return canvas
}

function fakeGl(run: PlayerRun, canvas: unknown): unknown {
  const constants = new Map<string, number>()
  const methods = new Map<string, (...args: unknown[]) => unknown>()
  const bits = new DataView(new ArrayBuffer(4))
  const note = (name: string, values: Iterable<unknown>) => {
    let index = 0
    for (const value of values) {
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) run.nonFinite ??= `${name}[${index}] = ${value}`
        run.drawn = Math.imul(run.drawn ^ gpuKey(value, bits), 0x01000193) >>> 0
      }
      index += 1
    }
  }
  const call = (name: string) => (...args: unknown[]): unknown => {
    if (name === 'bufferData' || name === 'bufferSubData') {
      const data = args.find((arg) => arg instanceof Float32Array)
      if (data) note(name, data as Float32Array)
    } else if (name.startsWith('uniform') || name === 'viewport' || name === 'scissor') {
      for (const arg of args) {
        if (arg instanceof Float32Array || Array.isArray(arg)) note(name, arg as number[])
        else note(name, [arg])
      }
    }
    if (name === 'getShaderParameter' || name === 'getProgramParameter') return true
    if (name === 'checkFramebufferStatus') return constantOf('FRAMEBUFFER_COMPLETE')
    if (name === 'getParameter') return GL_SIZES.has([...constants].find(([, v]) => v === args[0])?.[0] ?? '') ? 4096 : null
    if (name === 'getAttribLocation') return 0
    if (name === 'getError') return 0
    if (name === 'getUniformLocation' || name.startsWith('create')) return {}
    if (name === 'isContextLost') return false
    return null
  }
  const constantOf = (name: string) => {
    if (!constants.has(name)) constants.set(name, constants.size + 1)
    return constants.get(name)!
  }
  return new Proxy({ canvas, drawingBufferWidth: 300, drawingBufferHeight: 400 } as Record<string, unknown>, {
    get(target, name) {
      if (typeof name !== 'string' || name in target) return target[name as string]
      if (/^[A-Z][A-Z0-9_]*$/.test(name)) return constantOf(name)
      if (!methods.has(name)) methods.set(name, call(name))
      return methods.get(name)
    },
  })
}

/**
 * A float as the GPU hash takes it: the float32 the GPU is given, below 1/64 in size on a grid of 1e-6, from 1/64 up
 * with 14 bits of its mantissa (to about 6e-5 of itself, 0.02 of a pixel at 300). Two machines that round the last
 * bits differently (an arm64 and an x64 one) can hand the GPU neighbouring float32s for a value on the boundary
 * between them; at any size those two now share a key but for about one time in 500, while any change a page could
 * show still changes the hash.
 */
function gpuKey(value: number, bits: DataView): number {
  bits.setFloat32(0, value)
  const single = bits.getFloat32(0)
  if (Number.isFinite(single) && Math.abs(single) < 1 / 64) return Math.round(single * 1e6)
  return ((bits.getUint32(0) + 0x100) & ~0x1FF) >>> 0
}

/** A canvas past a browser's own size limits fails there; here it says so. */
const MAX_CANVAS_PIXELS = 16_384 * 16_384 / 4

/** The atlas as it decodes, whatever size the manifest says: small, so a run is quick. */
const ATLAS_EDGE = 256

/** The DOM, images and `Math.random` (seeded) a player in Node needs; returns what puts them back. */
export function installFakeDom(): () => void {
  const previous = new Map<string, unknown>()
  const set = (name: string, value: unknown) => {
    previous.set(name, (globalThis as Record<string, unknown>)[name])
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  }
  class Canvas {
    width = 300
    height = 150
    style: Record<string, string> = {}
    isConnected = true
    getContext: unknown = () => context2d(this)
    getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 400 } }
  }
  class FakeImage {
    width = ATLAS_EDGE
    height = ATLAS_EDGE
    naturalWidth = ATLAS_EDGE
    naturalHeight = ATLAS_EDGE
    complete = false
    crossOrigin = ''
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    get src() { return '' }
    set src(url: string) {
      if (!url) return
      this.complete = true
      queueMicrotask(() => this.onload?.())
    }
  }
  const { random } = Math
  Math.random = mulberry32(1)
  set('HTMLCanvasElement', Canvas)
  set('Image', FakeImage)
  set('document', { createElement: () => new Canvas() })
  resetCachedAtlasImagesForTests()
  return () => {
    Math.random = random
    resetCachedAtlasImagesForTests()
    for (const [name, value] of previous) {
      if (value === undefined) delete (globalThis as Record<string, unknown>)[name]
      else Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
    }
  }
}

/** Every crop reads as an opaque ellipse on clear ground: a drawing, to what looks for one's outline. */
function context2d(canvas: { width: number; height: number }): unknown {
  const target: Record<string, unknown> = {
    canvas,
    getImageData(_x: number, _y: number, w: number, h: number) {
      if (!(w >= 1 && h >= 1) || w * h > MAX_CANVAS_PIXELS) throw new RangeError(`canvas ${w}×${h}`)
      const data = new Uint8ClampedArray(w * h * 4)
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const dx = (x + 0.5) / w * 2 - 1
          const dy = (y + 0.5) / h * 2 - 1
          if (dx * dx + dy * dy > 1) continue
          const i = (y * w + x) * 4
          data[i] = 200
          data[i + 1] = 160
          data[i + 2] = 140
          data[i + 3] = 255
        }
      }
      return { data, width: w, height: h }
    },
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    measureText: () => ({ width: 10 }),
  }
  return new Proxy(target, {
    get: (held, name) => (name in held ? held[name as string] : () => {}),
    set: (held, name, value) => {
      held[name as string] = value
      return true
    },
  })
}
