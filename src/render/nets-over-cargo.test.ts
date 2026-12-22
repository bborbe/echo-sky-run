import { beforeEach, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { profileRules } from '../levels/level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, SKY_ROWS } from '../levels/test/test-harbour-joined.level.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { isRigging, parseLevel, tileAt } from '../physics/tilemap.ts'
import { SLING_H } from './art/harbour.ts'
import { Juice } from './juice.ts'
import { WorldPainter } from './world.ts'

// A net hangs in front of the cargo that passes it. The container used to cover the net and not Pip, who
// then seemed to hang on the container.

/** A 2d context that records every `drawImage`, and ignores the rest. */
function makeContext(draws: unknown[][] = []): CanvasRenderingContext2D {
  return new Proxy({} as Record<string, unknown>, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') return (...args: unknown[]): void => void draws.push(args)
      if (property === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      return (): void => {}
    },
    set(object, property, value) {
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

function drawsOf(sim: SimState): unknown[][] {
  const draws: unknown[][] = []
  new WorldPainter(undefined, LEVEL_META.artKit).draw(makeContext(draws), 480, 0, 0, {
    map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [], enemies: [], mushrooms: [],
    switches: sim.switches, nimbus: sim.nimbus, props: sim.props, cargo: sim.cargo.cargo, frames: sim.frames,
    usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: sim.power, invuln: 0, checkpointClaimed: false, respawnX: 0,
    pose: 'climb', poseFrame: 0, facing: 1, juice: new Juice(),
  })
  return draws
}

describe('a net and the cargo that passes behind it', () => {
  it('draws the net’s cells again right after the container that covers them, and before Pip', () => {
    const map = parseLevel(LEVEL_ROWS)
    const sim = createSim(map, undefined, profileRules(LEVEL_META))
    const lift = sim.cargo.cargo[2]
    for (let f = 0; f < 600 && !(lift.y < (SKY_ROWS + 8) * TILE && lift.y > (SKY_ROWS + 7) * TILE); f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
    const draws = drawsOf(sim)
    const at = draws.findIndex((d) => d.length === 3 && d[1] === lift.x && d[2] === Math.round(lift.y) - SLING_H)
    expect(at).toBeGreaterThan(-1)
    const cells = draws.filter((d, i) => i > at && d.length === 9).map((d) => [Number(d[1]) / TILE, Number(d[2]) / TILE])
    // Every cell of the net in the container's columns that its box touches, and nothing but net.
    const covered = []
    for (let row = Math.floor(lift.y / TILE); row * TILE < lift.y + lift.h; row++) {
      for (let col = lift.x / TILE; col * TILE < lift.x + lift.w; col++) if (isRigging(tileAt(map, col, row))) covered.push([col, row])
    }
    expect(covered.length).toBeGreaterThan(1)
    expect(cells).toEqual(expect.arrayContaining(covered))
    for (const [col, row] of cells) expect(isRigging(tileAt(map, col, row))).toBe(true)
    // Pip comes after them, in front of both.
    expect(draws.findLastIndex((d) => d.length === 9)).toBeLessThan(draws.length - 1)
  })
})
