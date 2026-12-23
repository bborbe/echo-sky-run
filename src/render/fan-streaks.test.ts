// The fan's streaks are drawn per tile, so a phase that belongs to the column makes the pattern jump
// at every tile edge. The streaks must run on smoothly over the whole fan field.

import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

interface Dab {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: string
}

function makeContext(): { ctx: CanvasRenderingContext2D; dabs: Dab[] } {
  const dabs: Dab[] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      dabs.push({ x, y, w, h, ink: String(target.fillStyle) })
    },
    drawImage: (): void => {},
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, dabs }
}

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

const MAP = parseLevel([
  '........................',
  '.EEEEEEEEEEEEEEEEEEEEEE.',
  '.S....................F.',
  '########################',
])
const FIRST_COL = 1
const LAST_COL = 22
/** The two streak rows of the fan row (row 1, floor at 32). */
const STREAK_ROWS = [20, 26]

function stateAt(sim: ReturnType<typeof createSim>, frame: number, alpha: number): WorldState {
  return {
    map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [],
    enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms, switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: frame, usedBlocks: sim.usedBlocks, tick: frame, alpha, power: sim.power,
    invuln: 0, checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  }
}

/** Baking the art is the slow part, so the tests share one painter. */
let PAINTER: WorldPainter | null = null

/** The streak offsets within their own tile, by column and row. */
function offsetsAt(sim: ReturnType<typeof createSim>, frame: number): Map<string, number> {
  const painter = (PAINTER ??= new WorldPainter())
  const { ctx, dabs } = makeContext()
  painter.draw(ctx, 400, 0, 0, stateAt(sim, frame, 1))
  const streaks = dabs.filter((d) => d.w === 6 && d.h === 1 && d.ink === INK.cream && STREAK_ROWS.includes(d.y))
  const offsets = new Map<string, number>()
  for (const d of streaks) {
    const col = Math.floor(d.x / 16)
    offsets.set(`${col}:${d.y}`, ((d.x % 16) + 16) % 16)
  }
  return offsets
}

describe('the fan streaks run smoothly over the whole field', () => {
  it('every tile draws the same phase, so no streak jumps at a tile edge', () => {
    const sim = createSim(MAP)
    // Frame 10: the fan blows right, its air 10 px along.
    const offsets = offsetsAt(sim, 10)
    for (const row of STREAK_ROWS) {
      const first = offsets.get(`${FIRST_COL}:${row}`)
      expect(first, `col ${FIRST_COL} row ${row}`).toBeDefined()
      for (let col = FIRST_COL; col <= LAST_COL; col++) {
        expect(offsets.get(`${col}:${row}`), `col ${col} row ${row}`).toBe(first)
      }
    }
  })

  it('moves every streak one pixel on with the air, wrapping inside its tile', () => {
    const sim = createSim(MAP)
    const before = offsetsAt(sim, 10)
    const after = offsetsAt(sim, 11)
    expect(before.size).toBe((LAST_COL - FIRST_COL + 1) * STREAK_ROWS.length)
    for (const [key, offset] of before) {
      expect(after.get(key), key).toBe((offset + 1) % 16)
    }
  })
})
