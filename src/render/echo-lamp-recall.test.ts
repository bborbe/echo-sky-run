import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from '../levels/test/test-5-1.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { worldStateOf } from './preview.ts'
import { WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel(LEVEL_ROWS)

interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly fill: string
  readonly alpha: number
}

/** A 2d context that records every fillRect with the fill and alpha it was drawn at. */
function makeContext(): { ctx: CanvasRenderingContext2D; rects: Rect[] } {
  const rects: Rect[] = []
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'fillRect') {
        return (x: number, y: number, w: number, h: number): void => {
          rects.push({ x, y, w, h, fill: String(target.fillStyle), alpha: Number(target.globalAlpha) })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, rects }
}

class StubCanvas {
  width = 0
  height = 0
  getContext(): CanvasRenderingContext2D {
    return makeContext().ctx
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): StubCanvas => new StubCanvas() }
})

/** The ghost's 11 x 10 box inside the current room's lamp glass (lamp0 at col 15, foot row 18). */
const LAMP = C.lamp0
const GHOST = { x: LAMP.col * TILE + TILE / 2 - 5, y: LAMP.row * TILE - 24 - 5, w: 11, h: 10 }

function stateAt(lampGhost: 'home' | 'carried' | 'out', frames: number, reducedMotion = false): WorldState {
  const sim = createSim(MAP, undefined, flagRules(LEVEL_META as never))
  sim.echoRoom = 0
  sim.frames = frames
  return {
    ...worldStateOf(sim, sim.player.x, sim.player.y, reducedMotion),
    frames,
    echoRooms: LEVEL_META.echoRooms,
    echoRoom: 0,
    echoLimit: 1,
    echoesLeft: 0,
    lampGhost,
  }
}

/** The ghost's outline pixels in the lamp, drawn in the Echo's light blue. */
function recallOutline(lampGhost: 'home' | 'carried' | 'out', frames: number, reducedMotion = false): Rect[] {
  const { ctx, rects } = makeContext()
  new WorldPainter().draw(ctx, 398, 0, 0, stateAt(lampGhost, frames, reducedMotion))
  return rects.filter(
    (r) =>
      r.fill === INK.echo &&
      r.w === 1 &&
      r.h === 1 &&
      r.x >= GHOST.x &&
      r.x < GHOST.x + GHOST.w &&
      r.y >= GHOST.y &&
      r.y < GHOST.y + GHOST.h,
  )
}

describe('the dark lamp while the ghost is out', () => {
  it('shows a quiet pulsing outline of the ghost inside the lamp, with no text or sign', () => {
    const start = recallOutline('out', 0)
    const peak = recallOutline('out', 22)
    const trough = recallOutline('out', 67)
    expect(start.length, 'the ghost outline is drawn inside the lamp').toBeGreaterThan(10)
    expect(peak.length).toBe(start.length)
    expect(trough.length).toBe(start.length)
    // The outline is the closed edge of the ghost, only the edge pixels.
    expect(start.length).toBeLessThan(50)
    // It pulses quietly: the alpha at the peak is above the trough, both within a quiet range.
    const a0 = start[0]!.alpha
    const ap = peak[0]!.alpha
    const at = trough[0]!.alpha
    expect(ap).toBeGreaterThan(a0)
    expect(a0).toBeGreaterThan(at)
    expect(ap).toBeLessThanOrEqual(0.8)
    expect(at).toBeGreaterThanOrEqual(0.3)
  })

  it('stays drawn and still under reduced motion', () => {
    const a = recallOutline('out', 0, true)
    const b = recallOutline('out', 22, true)
    expect(a.length, 'the outline is still drawn with reduced motion').toBeGreaterThan(10)
    expect(b.length).toBe(a.length)
    expect(b[0]!.alpha).toBe(a[0]!.alpha)
  })

  it('does not draw the recall outline while the ghost is in Pip’s hands', () => {
    expect(recallOutline('carried', 0).length).toBe(0)
    expect(recallOutline('carried', 22).length).toBe(0)
  })
})
