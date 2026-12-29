import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { anyArtLost, artCanvas, artStoreStats, forceArtLoss, forceArtRestore, scratchCanvas } from './art-store.ts'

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
    ['takes a 2d context', /\.\s*getContext\s*\(\s*['"]2d['"]\s*\)/],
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
    drawImage = (): void => {}
    clearRect = (): void => {}
    reset = (): void => {}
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
