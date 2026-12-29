import v8 from 'node:v8'
import vm from 'node:vm'
import { afterAll, describe, expect, it } from 'vitest'

// The pictures alive after every kit's scenery is preloaded must not exceed master's: 38 canvases and 64 MB
// with the stand-in canvas below. A kept recipe that shares a closure scope with a scratch canvas keeps that
// canvas alive with it — the probe of a trimmed strip is full height, and 36 of them cost about 301 MB.
// Measured with a real GC: WeakRefs only clear once the objects are collected.

const KITS = [
  'windmill-meadows',
  'brasswater-harbour',
  'prism-hollow',
  'tempest-works',
  'crown-of-hours',
  'thirteenth-hour',
] as const

/** A stand-in 2d context: enough for every scenery painter to run, with a painted band for the trim probe. */
class FakeContext {
  canvas: FakeCanvas
  constructor(canvas: FakeCanvas) {
    this.canvas = canvas
  }
  getImageData(_x: number, _y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } {
    const data = new Uint8ClampedArray(w * h * 4)
    const from = Math.floor(h * 0.4)
    const to = Math.floor(h * 0.6)
    for (let r = from; r < to; r++) for (let i = 0; i < w; i++) data[(r * w + i) * 4 + 3] = 255
    return { data, width: w, height: h }
  }
  createImageData(w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } {
    return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }
  }
  createLinearGradient(): { addColorStop(): void } {
    return { addColorStop: () => undefined }
  }
  createRadialGradient(): { addColorStop(): void } {
    return { addColorStop: () => undefined }
  }
}
for (const name of [
  'drawImage', 'clearRect', 'fillRect', 'strokeRect', 'save', 'restore', 'translate', 'scale', 'rotate',
  'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'quadraticCurveTo',
  'bezierCurveTo', 'fill', 'stroke', 'clip', 'putImageData', 'setTransform', 'transform', 'setLineDash',
  'fillText', 'reset', 'roundRect',
] as const) {
  ;(FakeContext.prototype as unknown as Record<string, () => void>)[name] = function () {}
}

class FakeCanvas extends EventTarget {
  width = 0
  height = 0
  style: Record<string, string> = {}
  private ctx: FakeContext | null = null
  getContext(): FakeContext {
    return (this.ctx ??= new FakeContext(this))
  }
}

const g = globalThis as unknown as { document?: unknown; CanvasRenderingContext2D?: unknown }

afterAll(() => {
  delete g.document
  delete g.CanvasRenderingContext2D
})

describe('the preloaded scenery keeps no scratch canvas alive', () => {
  it('all six kits preloaded stay at master: 38 canvases and 64 MB alive after GC', async () => {
    v8.setFlagsFromString('--expose_gc')
    const gc = vm.runInNewContext('gc') as () => void
    g.CanvasRenderingContext2D = FakeContext
    const refs: WeakRef<FakeCanvas>[] = []
    g.document = {
      createElement: () => {
        const canvas = new FakeCanvas()
        refs.push(new WeakRef(canvas))
        return canvas
      },
    }
    const bg = await import('./background.ts')
    for (const kit of KITS) bg.preloadScenery(kit)
    for (let i = 0; i < 6; i++) {
      gc()
      await new Promise((resolve) => setTimeout(resolve, 30))
    }
    let alive = 0
    let bytes = 0
    let fullHeight = 0
    for (const ref of refs) {
      const canvas = ref.deref()
      if (canvas === undefined) continue
      alive += 1
      bytes += canvas.width * canvas.height * 4
      if (canvas.height === 672) fullHeight += 1
    }
    expect(alive, `${alive} canvases alive`).toBeLessThanOrEqual(38)
    expect(fullHeight, `${fullHeight} untrimmed full-height canvases alive`).toBe(0)
    expect(bytes, `${Math.round(bytes / 1_000_000)} MB alive`).toBeLessThanOrEqual(65_000_000)
  }, 30000)
})
