import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  anyArtLost,
  anyViewLost,
  artCanvas,
  artFrameIncomplete,
  artRestoreCount,
  artStoreStats,
  beginArtFrame,
  context2d,
  forceArtLoss,
  forceArtRestore,
  onArtRestored,
  scratchCanvas,
  verifyAllPictures,
} from './art-store.ts'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')
const STORE = 'render/art-store.ts'

/** Comments out, so a mention in prose (pixel-canvas.ts) is not a call. */
function codeOf(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(path))
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) out.push(path)
  }
  return out
}

describe('every picture made in advance goes through the art store', () => {
  // A picture made anywhere else would not listen to contextlost and would stay blank after a graphics
  // reset. The store is the one place that creates a canvas or takes a 2d context.
  const forbidden: readonly [string, RegExp][] = [
    ['creates a canvas', /document\s*\.\s*createElement\s*\(\s*['"`]canvas['"`]\s*\)/],
    ['creates an OffscreenCanvas', /\bnew\s+OffscreenCanvas\b/],
    ['takes a 2d context', /\.\s*getContext\s*\(\s*['"`]2d['"`]/],
  ]

  it('no other file creates a canvas or takes a 2d context', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      const rel = relative(SRC, file)
      if (rel === STORE) continue
      const code = codeOf(readFileSync(file, 'utf8'))
      for (const [what, pattern] of forbidden) if (pattern.test(code)) offenders.push(`${rel}: ${what}`)
    }
    expect(offenders).toEqual([])
  })

  it('the store itself is the one place', () => {
    const code = codeOf(readFileSync(join(SRC, STORE), 'utf8'))
    expect(code).toMatch(/document\s*\.\s*createElement\s*\(\s*['"]canvas['"]\s*\)/)
  })
})

describe('a lost picture repaints itself on the next draw', () => {
  type Listener = (event: Event) => void
  class FakeContext {
    private ink = [0, 0, 0, 0]
    drawImage = (): void => {}
    clearRect = (): void => {}
    reset = (): void => {}
    fillRect = (): void => {}
    set fillStyle(value: string) {
      const n = parseInt(String(value).slice(1), 16)
      this.ink = Number.isNaN(n) ? [0, 0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]
    }
    get fillStyle(): string {
      return '#000000'
    }
    getImageData = (_x: number, _y: number, w: number, h: number): { data: Uint8ClampedArray } => {
      const data = new Uint8ClampedArray(w * h * 4)
      for (let i = 0; i < data.length; i += 4) data.set(this.ink, i)
      return { data }
    }
  }
  class FakeCanvas {
    width = 0
    height = 0
    readonly ctx = new FakeContext()
    private readonly listeners = new Map<string, Listener[]>()
    addEventListener(type: string, listener: Listener): void {
      const list = this.listeners.get(type) ?? []
      list.push(listener)
      this.listeners.set(type, list)
    }
    dispatchEvent(event: Event): boolean {
      for (const listener of this.listeners.get(event.type) ?? []) listener(event)
      return true
    }
    getContext(): CanvasRenderingContext2D {
      return this.ctx as unknown as CanvasRenderingContext2D
    }
  }

  afterEach(() => {
    delete (globalThis as unknown as { document?: unknown }).document
    delete (globalThis as unknown as { CanvasRenderingContext2D?: unknown }).CanvasRenderingContext2D
  })

  const stubBrowser = (): void => {
    ;(globalThis as unknown as { CanvasRenderingContext2D: unknown }).CanvasRenderingContext2D = FakeContext
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => new FakeCanvas(),
    }
  }

  it('marks a canvas lost, then paints it again when a drawImage needs it', () => {
    stubBrowser()
    let paints = 0
    const picture = artCanvas(2, 2, () => {
      paints += 1
    })
    expect(paints).toBe(1)
    const dest = scratchCanvas(2, 2)

    picture.dispatchEvent(new Event('contextlost'))
    expect(anyArtLost()).toBe(true)
    const lost = artStoreStats()
    expect(lost.lostCanvases).toBe(1)
    expect(lost.dirty).toBe(1)

    picture.dispatchEvent(new Event('contextrestored'))
    expect(anyArtLost()).toBe(false)
    // Restored but not yet drawn: still blank, still waiting.
    expect(paints).toBe(1)
    expect(artStoreStats().dirty).toBe(1)

    // The next draw that needs it paints it first, once.
    dest.ctx.drawImage(picture, 0, 0)
    expect(paints).toBe(2)
    expect(artStoreStats().dirty).toBe(0)
    dest.ctx.drawImage(picture, 0, 0)
    expect(paints).toBe(2)
  })

  it('watches the view canvases apart, and tells the shell a restore happened', () => {
    stubBrowser()
    const view = document.createElement('canvas') as unknown as FakeCanvas
    context2d(view as unknown as HTMLCanvasElement)
    const restored: number[] = []
    onArtRestored(() => restored.push(1))
    const before = artRestoreCount()
    expect(anyViewLost()).toBe(false)
    view.dispatchEvent(new Event('contextlost'))
    expect(anyArtLost()).toBe(true)
    expect(anyViewLost()).toBe(true)
    expect(restored.length).toBe(0)
    view.dispatchEvent(new Event('contextrestored'))
    expect(anyArtLost()).toBe(false)
    expect(anyViewLost()).toBe(false)
    expect(restored.length).toBe(1)
    expect(artRestoreCount()).toBe(before + 1)
  })

  it('a frame that meets a still-lost picture is incomplete, and complete once it is back', () => {
    stubBrowser()
    let paints = 0
    const picture = artCanvas(1, 1, () => {
      paints += 1
    })
    const dest = scratchCanvas(1, 1)
    picture.dispatchEvent(new Event('contextlost'))
    beginArtFrame()
    dest.ctx.drawImage(picture, 0, 0)
    expect(artFrameIncomplete()).toBe(true)
    expect(paints).toBe(1)
    picture.dispatchEvent(new Event('contextrestored'))
    beginArtFrame()
    dest.ctx.drawImage(picture, 0, 0)
    expect(artFrameIncomplete()).toBe(false)
    expect(paints).toBe(2)
  })

  it('only a lost view canvas holds the game: a lost picture off screen does not', () => {
    stubBrowser()
    const view = document.createElement('canvas') as unknown as FakeCanvas
    context2d(view as unknown as HTMLCanvasElement)
    const picture = artCanvas(1, 1, () => {})
    const other = scratchCanvas(1, 1)
    view.dispatchEvent(new Event('contextlost'))
    picture.dispatchEvent(new Event('contextlost'))
    expect(anyViewLost()).toBe(true)
    view.dispatchEvent(new Event('contextrestored'))
    expect(anyViewLost()).toBe(false)
    expect(anyArtLost()).toBe(true)
    // A frame that draws other pictures is complete even while `picture` stays lost off screen.
    beginArtFrame()
    other.ctx.drawImage(artCanvas(1, 1, () => {}), 0, 0)
    expect(artFrameIncomplete()).toBe(false)
    picture.dispatchEvent(new Event('contextrestored'))
    expect(anyArtLost()).toBe(false)
    // Paint it again so it is not left waiting for the tests that follow.
    other.ctx.drawImage(picture, 0, 0)
  })

  it('the verify hook paints every painted picture again and skips one still waiting', () => {
    stubBrowser()
    let paints = 0
    const a = artCanvas(1, 1, () => {
      paints += 1
    })
    const b = artCanvas(1, 1, () => {
      paints += 1
    })
    expect(paints).toBe(2)
    a.dispatchEvent(new Event('contextlost'))
    a.dispatchEvent(new Event('contextrestored'))
    // `a` is restored but not painted yet (dirty): the hook skips it; `b` is painted again and compared.
    const result = verifyAllPictures()
    expect(result.skippedDirty).toBe(1)
    expect(result.checked).toBeGreaterThanOrEqual(1)
    expect(result.mismatched).toEqual([])
    expect(paints).toBe(3)
    // A dirty canvas is painted by the next draw, not left behind.
    const dest = scratchCanvas(1, 1)
    dest.ctx.drawImage(a, 0, 0)
    expect(paints).toBe(4)
    void b
  })

  it('a recipe that paints differently the second time is reported by the verify hook', () => {
    stubBrowser()
    let call = 0
    artCanvas(1, 1, (ctx) => {
      call += 1
      ctx.fillStyle = call === 1 ? '#112233' : '#445566'
      ctx.fillRect(0, 0, 1, 1)
    })
    const result = verifyAllPictures()
    expect(result.mismatched.length).toBeGreaterThanOrEqual(1)
  })

  it('a picture whose recipe draws a still-lost source stays dirty: staggered return, repaint and first paint', () => {
    class NestedContext {
      readonly px = new Set<string>()
      reset(): void {
        this.px.clear()
      }
      clearRect(): void {
        this.px.clear()
      }
      drawImage(image: { ctx: NestedContext }): void {
        for (const p of image.ctx.px) this.px.add(p)
      }
      ink(name: string): void {
        this.px.add(name)
      }
    }
    class NestedCanvas extends EventTarget {
      width = 0
      height = 0
      readonly ctx = new NestedContext()
      getContext(): NestedContext {
        return this.ctx
      }
    }
    ;(globalThis as unknown as { CanvasRenderingContext2D: unknown }).CanvasRenderingContext2D = NestedContext
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => new NestedCanvas(),
    }
    const view = new NestedCanvas()
    const v = context2d(view as unknown as HTMLCanvasElement)
    const tile = artCanvas(1, 1, (c) => (c as unknown as NestedContext).ink('tile')) as unknown as NestedCanvas
    const level = artCanvas(1, 1, (c) => {
      const n = c as unknown as NestedContext
      n.ink('sky')
      n.drawImage(tile as unknown as { ctx: NestedContext })
    }) as unknown as NestedCanvas
    const show = (): string => [...level.ctx.px].join(',')
    expect(show()).toBe('sky,tile')

    forceArtLoss()
    const back = (c: NestedCanvas): void => {
      c.dispatchEvent(new Event('contextrestored'))
    }
    back(view)
    back(level)
    // Tile is still lost: level cannot be painted whole and must stay dirty.
    beginArtFrame()
    v.drawImage(level as unknown as HTMLCanvasElement, 0, 0)
    expect(artFrameIncomplete()).toBe(true)
    expect(show()).toBe('sky')
    beginArtFrame()
    v.drawImage(level as unknown as HTMLCanvasElement, 0, 0)
    expect(artFrameIncomplete()).toBe(true)

    back(tile)
    beginArtFrame()
    v.drawImage(level as unknown as HTMLCanvasElement, 0, 0)
    expect(artFrameIncomplete()).toBe(false)
    expect(show()).toBe('sky,tile')
    for (let i = 0; i < 5; i++) v.drawImage(level as unknown as HTMLCanvasElement, 0, 0)
    expect(show()).toBe('sky,tile')

    // A picture first made while its source is lost stays dirty until its source is back.
    tile.dispatchEvent(new Event('contextlost'))
    tile.ctx.px.clear()
    const next = artCanvas(1, 1, (c) => {
      const n = c as unknown as NestedContext
      n.ink('sky')
      n.drawImage(tile as unknown as { ctx: NestedContext })
    }) as unknown as NestedCanvas
    expect([...next.ctx.px].join(',')).toBe('sky')
    back(tile)
    beginArtFrame()
    v.drawImage(next as unknown as HTMLCanvasElement, 0, 0)
    expect(artFrameIncomplete()).toBe(false)
    expect([...next.ctx.px].join(',')).toBe('sky,tile')
  })

  it('only a scratch canvas lost (no dirty picture) makes a frame incomplete, and complete after its return', async () => {
    // A fresh store: no other test's pictures are dirty or lost here, so the check is entered by lost alone.
    vi.resetModules()
    const fresh = await import('./art-store.ts')
    stubBrowser()
    const scratch = fresh.scratchCanvas(1, 1)
    const dest = fresh.scratchCanvas(1, 1)
    scratch.canvas.dispatchEvent(new Event('contextlost'))
    expect(fresh.artStoreStats().dirty).toBe(0)
    expect(fresh.artLostCount()).toBe(1)
    fresh.beginArtFrame()
    dest.ctx.drawImage(scratch.canvas, 0, 0)
    expect(fresh.artFrameIncomplete()).toBe(true)
    scratch.canvas.dispatchEvent(new Event('contextrestored'))
    fresh.beginArtFrame()
    dest.ctx.drawImage(scratch.canvas, 0, 0)
    expect(fresh.artFrameIncomplete()).toBe(false)
  })

  it('a forced loss and restore, the runner without a graphics card', () => {
    stubBrowser()
    let paints = 0
    const picture = artCanvas(1, 1, () => {
      paints += 1
    })
    forceArtLoss()
    expect(anyArtLost()).toBe(true)
    forceArtRestore()
    expect(anyArtLost()).toBe(false)
    scratchCanvas(1, 1).ctx.drawImage(picture, 0, 0)
    expect(paints).toBe(2)
  })
})
