import { beforeEach, describe, expect, it } from 'vitest'
import type { Enemy } from '../game/enemies.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { profileRules } from '../levels/level-rules.ts'
import { HATCH_LURE, MOMENT_LURE } from '../levels/test/test-2-3-player.ts'
import { BOT, GULL_DOCK_ROW, HATCH, LEVEL_META, LEVEL_ROWS, MOMENT, QUAY_ROW } from '../levels/test/test-2-3.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { worldStateOf } from './preview.ts'
import { WorldPainter, type WorldState } from './world.ts'

// A hovering Hook-Gull hurts only under `gullGuards`, so its warning may be seen only there.

/** The red of the `!`. */
const ALARM = '#FF4A3D'

interface Fill {
  readonly colour: string
  readonly x: number
  readonly y: number
}

function makeContext(fills: Fill[] = []): CanvasRenderingContext2D {
  const object: Record<string, unknown> = { fillStyle: '' }
  return new Proxy(object, {
    get(_, property) {
      if (property === 'fillRect') return (x: number, y: number): void => void fills.push({ colour: String(object.fillStyle), x, y })
      if (property === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      if (property in object) return object[property as string]
      return (): void => {}
    },
    set(_, property, value) {
      object[property as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext()
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): StubCanvas => new StubCanvas() }
})

const MAP = parseLevel(LEVEL_ROWS)

/** The room with Pip standing at `x` on `row`, and the gull whose place is at `col`. */
function standing(x: number, row: number, col: number): { sim: SimState; gull: Enemy } {
  const sim = createSim(MAP, undefined, profileRules(LEVEL_META))
  sim.player.x = x
  sim.player.y = row * TILE - sim.player.h
  return { sim, gull: sim.enemies.enemies.find((e) => e.kind === 'hook-gull' && e.homeX === col * TILE)! }
}

/** Where a red sign is painted over this gull. */
function signs(sim: SimState, gull: Enemy, over: Partial<WorldState> = {}): Fill[] {
  const fills: Fill[] = []
  new WorldPainter(undefined, LEVEL_META.artKit).draw(makeContext(fills), 480, 0, 0, { ...worldStateOf(sim, sim.player.x, sim.player.y), ...over })
  return fills.filter((f) => f.colour === ALARM && Math.abs(f.x - gull.x - gull.w / 2) <= 2)
}

describe('a gull that guards its place', () => {
  it.each([
    ['the hatch', HATCH_LURE.from, GULL_DOCK_ROW, HATCH.col],
    ['the moment', MOMENT_LURE.from, QUAY_ROW, MOMENT.gullCol],
  ])('warns with a red sign over its head where he stands to jump: %s', (_name, x, row, col) => {
    const { sim, gull } = standing(x, row, col)
    const red = signs(sim, gull)
    expect(red.length).toBeGreaterThan(0)
    for (const f of red) expect(f.y).toBeLessThan(gull.y)
  })

  it('does not warn while he is far away', () => {
    const { sim, gull } = standing(BOT.liftCol * TILE, GULL_DOCK_ROW, HATCH.col)
    expect(signs(sim, gull)).toEqual([])
  })

  it('does not warn where the rule is off: there the hovering gull is harmless', () => {
    const { sim, gull } = standing(HATCH_LURE.from, GULL_DOCK_ROW, HATCH.col)
    expect(signs(sim, gull, { gullGuards: undefined })).toEqual([])
  })

  it('does not warn while it locks on, dives or flies home', () => {
    const { sim, gull } = standing(HATCH_LURE.from, GULL_DOCK_ROW, HATCH.col)
    gull.lock = 5
    expect(signs(sim, gull)).toEqual([])
    gull.lock = 0
    gull.y += 20
    expect(signs(sim, gull)).toEqual([])
    gull.dive = 40
    expect(signs(sim, gull)).toEqual([])
  })
})
