// Every picture the game draws in advance and keeps: baked sprites, level tiles, glyphs, parallax strips, the
// sky, still previews, thumbnails and the kit scenery. One place owns how such a canvas is made and kept.
//
// The browser can take the graphics memory away at any moment: a GPU process crash, a driver reset or a single
// canvas losing its context. Every canvas then comes back blank. Each canvas made here carries the recipe that
// painted it; a lost canvas is marked dirty, and the first drawImage that needs it after its context is restored
// paints it again. Nothing else has to know about a reset: there is no list of caches to clear, and a new picture
// cannot be forgotten because no other file may create a canvas or a 2d context (`art-store.guard.test.ts`).
//
// The check per draw is a property read on the source canvas behind one flag: while nothing is lost or dirty the
// wrapper does nothing but forward the call.

type Paint = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void

interface Entry {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D
  /** The recipe that paints the whole picture again, or null for a canvas that is only drawn into (the view). */
  readonly paint: Paint | null
  /** The pixels are gone or stale and the recipe has not run since. */
  dirty: boolean
  /** The canvas's context is lost and has not been restored yet. */
  lost: boolean
  /** Set while the recipe runs, so a recipe that reads itself can never recurse. */
  painting: boolean
  /** How many times the recipe has painted the picture. */
  repaints: number
}

/** The entry hangs off its canvas by this key: one property read per drawImage, no map lookup. */
const ENTRY = Symbol('art-entry')

const entries = new WeakMap<HTMLCanvasElement, Entry>()
/** Live entries, weakly, so the test inventory never keeps a discarded canvas alive. */
const live: WeakRef<Entry>[] = []
/** When the live list next compacts itself: doubling, so pruning is amortised O(1) per canvas. */
let pruneAt = 4096
let dirtyCount = 0
let lostCount = 0
let repaintCount = 0
let repaintMs = 0
/** The 2d contexts whose drawImage is already wrapped. */
const wrapped = new WeakSet<object>()

function entryOf(canvas: unknown): Entry | undefined {
  if (canvas === null || typeof canvas !== 'object') return undefined
  return (canvas as Record<symbol, Entry | undefined>)[ENTRY]
}

/** One entry per canvas, with its context wrapped and its loss watched. */
function register(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, paint: Paint | null): Entry {
  const entry: Entry = { canvas, ctx, paint, dirty: false, lost: false, painting: false, repaints: 0 }
  entries.set(canvas, entry)
  ;(canvas as unknown as Record<symbol, Entry>)[ENTRY] = entry
  live.push(new WeakRef(entry))
  if (live.length > pruneAt) {
    liveEntries()
    pruneAt = Math.max(4096, live.length * 2)
  }
  wrapContext(ctx)
  // Do NOT preventDefault on contextlost: on a 2d canvas that suppresses the automatic contextrestored.
  if (typeof canvas.addEventListener === 'function') {
    canvas.addEventListener('contextlost', () => markLost(entry))
    canvas.addEventListener('contextrestored', () => markRestored(entry))
  }
  return entry
}

function markLost(entry: Entry): void {
  if (entry.lost) return
  entry.lost = true
  lostCount += 1
  if (entry.paint !== null && !entry.dirty) {
    entry.dirty = true
    dirtyCount += 1
  }
}

function markRestored(entry: Entry): void {
  if (!entry.lost) return
  entry.lost = false
  lostCount = Math.max(0, lostCount - 1)
}

/** Paint a dirty canvas again from its recipe. Its context is reset first, as a fresh canvas would be. */
function repaint(entry: Entry): void {
  const { canvas, ctx, paint } = entry
  if (paint === null || entry.painting) return
  entry.painting = true
  const started = performance.now()
  try {
    const resettable = ctx as unknown as { reset?: () => void }
    if (typeof resettable.reset === 'function') resettable.reset()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    paint(ctx, canvas)
    entry.repaints += 1
    repaintCount += 1
    if (entry.dirty) {
      entry.dirty = false
      dirtyCount = Math.max(0, dirtyCount - 1)
    }
  } catch (error) {
    // A broken recipe must never stop the frame loop: the canvas stays blank and the failure is loud.
    console.error('art-store: repaint failed', error)
  } finally {
    entry.painting = false
    repaintMs += performance.now() - started
  }
}

/**
 * Wrap a 2d context so that drawing a dirty picture paints it first. The wrapper forwards every call with its
 * own arity, so a clean frame allocates nothing and costs one property read per drawImage.
 */
function wrapContext(ctx: CanvasRenderingContext2D): void {
  // Only a real browser context is wrapped: a test's stand-in context is a plain object or a Proxy, and
  // wrapping a Proxy whose get trap returns a fresh function would recurse.
  if (typeof CanvasRenderingContext2D === 'undefined' || !(ctx instanceof CanvasRenderingContext2D)) return
  if (wrapped.has(ctx)) return
  const original = ctx.drawImage
  if (typeof original !== 'function') return
  wrapped.add(ctx)
  const raw = original as unknown as (this: CanvasRenderingContext2D, ...args: unknown[]) => void
  const repaintIfDirty = (image: unknown): void => {
    const entry = entryOf(image)
    if (entry !== undefined && entry.dirty && !entry.lost) repaint(entry)
  }
  const wrapper = function (
    this: CanvasRenderingContext2D,
    image: CanvasImageSource,
    a?: number,
    b?: number,
    c?: number,
    d?: number,
    e?: number,
    f?: number,
    g?: number,
    h?: number,
  ): void {
    if (dirtyCount > 0) repaintIfDirty(image)
    switch (arguments.length) {
      case 3:
        return raw.call(this, image, a, b)
      case 5:
        return raw.call(this, image, a, b, c, d)
      case 9:
        return raw.call(this, image, a, b, c, d, e, f, g, h)
      default:
        return raw.apply(this, arguments as unknown as unknown[])
    }
  }
  ;(ctx as unknown as { drawImage: unknown }).drawImage = wrapper
}

function newElement(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  return canvas
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return ctx
}

/**
 * A picture drawn in advance: the canvas is made at `w` by `h`, `paint` runs now, and the same recipe runs
 * again after a graphics reset. Everything the picture needs must come from the recipe's arguments and closure;
 * a recipe must paint the whole picture from a blank canvas, never on top of what was there before.
 */
export function artCanvas(w: number, h: number, paint: Paint, initial?: Paint): HTMLCanvasElement {
  const canvas = newElement(w, h)
  const ctx = contextOf(canvas)
  const entry = register(canvas, ctx, paint)
  entry.painting = true
  try {
    ;(initial ?? paint)(ctx, canvas)
  } finally {
    entry.painting = false
  }
  return canvas
}

/**
 * A working canvas the game paints on every use or every frame (a scratch sheet, a copy buffer): it holds no
 * kept picture, so it has no recipe. It is still watched, so its loss pauses the game until it is back.
 */
export function scratchCanvas(w: number, h: number): { readonly canvas: HTMLCanvasElement; readonly ctx: CanvasRenderingContext2D } {
  const canvas = newElement(w, h)
  const ctx = contextOf(canvas)
  register(canvas, ctx, null)
  return { canvas, ctx }
}

/** The 2d context of a canvas that is only drawn into (the two view canvases), wrapped and watched. */
export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = contextOf(canvas)
  if (!entries.has(canvas)) register(canvas, ctx, null)
  else wrapContext(ctx)
  return ctx
}

/** A raw canvas with no store entry, for a test stub that needs an element of its own. */
export function rawCanvas(w: number, h: number): HTMLCanvasElement {
  return newElement(w, h)
}

/** Paint a dirty picture now, for a read that does not go through drawImage (getImageData, pixel probes). */
export function ensurePainted(canvas: HTMLCanvasElement): void {
  const entry = entries.get(canvas)
  if (entry !== undefined && entry.dirty && !entry.lost) repaint(entry)
}

/** The canvas's pixels, painted first if the graphics were reset since the picture was made. */
export function canvasPixels(canvas: HTMLCanvasElement): ImageData {
  ensurePainted(canvas)
  return contextOf(canvas).getImageData(0, 0, canvas.width, canvas.height)
}

/** True while any watched canvas is lost and has not been restored: the game waits. */
export function anyArtLost(): boolean {
  if (lostCount <= 0) return false
  // A discarded canvas that was lost never restores; recount the live ones so it cannot hold the game.
  lostCount = liveEntries().reduce((n, entry) => n + (entry.lost ? 1 : 0), 0)
  return lostCount > 0
}

export interface ArtStoreStats {
  readonly lost: boolean
  readonly lostCanvases: number
  readonly tracked: number
  readonly dirty: number
  readonly repaints: number
  /** Milliseconds spent painting pictures again since the page loaded (the reset's own cost). */
  readonly repaintMs: number
  /** Backing-store bytes of every kept picture (width x height x 4). */
  readonly bytes: number
  readonly canvases: readonly { readonly width: number; readonly height: number; readonly lost: boolean; readonly dirty: boolean; readonly repaints: number }[]
}

function liveEntries(): Entry[] {
  const out: Entry[] = []
  let write = 0
  for (let i = 0; i < live.length; i++) {
    const entry = live[i]!.deref()
    if (entry === undefined) continue
    live[write++] = live[i]!
    out.push(entry)
  }
  live.length = write
  return out
}

/** The test inventory: every live picture, how much memory it holds and whether it still waits to be painted. */
export function artStoreStats(): ArtStoreStats {
  const list = liveEntries()
  let bytes = 0
  let tracked = 0
  let dirty = 0
  let lost = 0
  const canvases = list.map((entry) => {
    if (entry.paint !== null) {
      tracked += 1
      bytes += entry.canvas.width * entry.canvas.height * 4
    }
    if (entry.dirty) dirty += 1
    if (entry.lost) lost += 1
    return {
      width: entry.canvas.width,
      height: entry.canvas.height,
      lost: entry.lost,
      dirty: entry.dirty,
      repaints: entry.repaints,
    }
  })
  return { lost: lost > 0, lostCanvases: lost, tracked, dirty, repaints: repaintCount, repaintMs, bytes, canvases }
}

/**
 * The automatic test's way to produce the loss when a runner has no graphics card: blank every picture and send
 * each canvas its own contextlost, exactly the state a GPU process crash leaves behind.
 */
export function forceArtLoss(): void {
  for (const entry of liveEntries()) {
    if (entry.lost) continue
    try {
      entry.ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height)
    } catch {
      // A context already gone needs no clearing.
    }
    if (typeof entry.canvas.dispatchEvent === 'function') entry.canvas.dispatchEvent(new Event('contextlost'))
    else markLost(entry)
  }
}

/** The automatic test's way back: every lost canvas gets its own contextrestored. */
export function forceArtRestore(): void {
  for (const entry of liveEntries()) {
    if (!entry.lost) continue
    if (typeof entry.canvas.dispatchEvent === 'function') entry.canvas.dispatchEvent(new Event('contextrestored'))
    else markRestored(entry)
  }
}
