import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { animation } from './art/catalogue.ts'
import { worldStateOf } from './preview.ts'
import { WorldPainter, type WorldState } from './world.ts'

/** The enemy-free map the recorded run was made on — enemies are not what this test is about. */
const MAP = parseLevel(OLD_LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

/** The badge's screen position, mirrored from `world.ts` so the assertion names what it expects. */
const BADGE = { x: 4, y: 4 }

interface Draw {
  readonly img: { width: number; height: number }
  readonly x: number
  readonly y: number
}

/** A recording 2d context: enough of the canvas surface for `paint` and the world draw. */
function makeContext(): { ctx: CanvasRenderingContext2D; draws: Draw[] } {
  const draws: Draw[] = []
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, x: number, y: number): void => {
          draws.push({ img, x, y })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, draws }
}

/** A canvas stub: `paint` writes pixels into one, and the atlas reads its size back. */
class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

function stateFor(goggles: boolean): WorldState {
  const sim = createSim(MAP)
  return { ...worldStateOf(sim, sim.player.x, sim.player.y), goggles }
}

describe('the Echo Goggles badge', () => {
  it('draws the goggles top-left while the level grants them', () => {
    const { ctx, draws } = makeContext()
    const painter = new WorldPainter()
    painter.draw(ctx, 320, 0, 0, stateFor(true))
    const badge = draws.filter((d) => d.x === BADGE.x && d.y === BADGE.y)
    expect(badge, 'no draw at the badge position').toHaveLength(1)
    // The goggles sprite's own size, not a look-alike: 16×10.
    const goggles = animation('echo-goggles').frames[0]
    expect(badge[0].img.width).toBe(goggles[0].length)
    expect(badge[0].img.height).toBe(goggles.length)
    expect(badge[0].img.width).toBe(16)
    expect(badge[0].img.height).toBe(10)
  })

  it('draws nothing there when the level grants no goggles', () => {
    const { ctx, draws } = makeContext()
    const painter = new WorldPainter()
    painter.draw(ctx, 320, 0, 0, stateFor(false))
    expect(draws.filter((d) => d.x === BADGE.x && d.y === BADGE.y)).toEqual([])
  })

  it('draws the badge once, not once per frame of the animation', () => {
    const { ctx, draws } = makeContext()
    const painter = new WorldPainter()
    painter.draw(ctx, 320, 0, 0, stateFor(true))
    const sized = draws.filter((d) => d.img.width === 16 && d.img.height === 10)
    expect(sized).toHaveLength(1)
  })
})
