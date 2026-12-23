// The fan's streaks are drawn per tile, so a phase that belongs to the column makes the pattern jump
// at every tile edge. The streaks must run on smoothly over the whole fan field, and show where the air goes.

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
  readonly alpha: number
}

function makeContext(): { ctx: CanvasRenderingContext2D; dabs: Dab[] } {
  const dabs: Dab[] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      dabs.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) })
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
/** The fan's air in px: its first and last column, and row 1. */
const LEFT = 16
const RIGHT = 23 * 16
/** The body line of the upper lane; an arrow head reaches two px to each side of it. */
const LANE_Y = 20
const PERIOD = 32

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

/** One ink's strength at each px of the air, from the painter's own rectangles. */
function airAt(map: ReturnType<typeof parseLevel>, frame: number, ink: string = INK.cream): (x: number, y: number) => number {
  const sim = createSim(map)
  const painter = (PAINTER ??= new WorldPainter())
  const { ctx, dabs } = makeContext()
  painter.draw(ctx, 400, 0, 0, stateAt(sim, frame, 1))
  const seen = new Map<string, number>()
  for (const d of dabs) {
    // Only the streaks: they are thin, half transparent or not, and lie in the air's rows.
    if (d.ink !== ink || d.y < 16 || d.y + d.h > 32) continue
    for (let x = d.x; x < d.x + d.w; x++) for (let y = d.y; y < d.y + d.h; y++) seen.set(`${x}:${y}`, d.alpha)
  }
  return (x, y) => seen.get(`${x}:${y}`) ?? 0
}
const fanAt = (frame: number): ((x: number, y: number) => number) => airAt(MAP, frame)

/** Where the arrow heads are: the columns that reach two px to the side, and the way the head points there. */
function heads(air: (x: number, y: number) => number): { x: number; way: number; strength: number }[] {
  const found: { x: number; way: number; strength: number }[] = []
  for (let x = LEFT + 3; x < RIGHT - 3; x++) {
    if (air(x, LANE_Y - 2) === 0) continue
    // The tip lies two px ahead of the head's widest column, the body behind it.
    found.push({ x, way: air(x + 1, LANE_Y - 1) > 0 ? 1 : -1, strength: air(x, LANE_Y - 2) })
  }
  return found
}

describe('the fan streaks run smoothly over the whole field', () => {
  it('repeats the same streak over all tiles, so none jumps at a tile edge', () => {
    for (const frame of [10, 17, 100, 130, 200]) {
      const air = fanAt(frame)
      for (let y = 16; y < 32; y++) {
        for (let x = LEFT; x < RIGHT - PERIOD; x++) expect(air(x + PERIOD, y), `frame ${frame} at ${x},${y}`).toBe(air(x, y))
      }
    }
  })

  it('moves every streak one pixel on with the air, both ways, and never out of the field', () => {
    for (const [frame, way] of [[10, 1], [130, -1]] as const) {
      const before = fanAt(frame)
      const after = fanAt(frame + 1)
      for (let y = 16; y < 32; y++) {
        for (let x = LEFT + 1; x < RIGHT - 1; x++) expect(after(x + way, y), `frame ${frame} at ${x},${y}`).toBe(x + way < LEFT || x + way >= RIGHT ? 0 : before(x, y))
        for (const x of [LEFT - 1, RIGHT]) expect(before(x, y)).toBe(0)
      }
    }
  })
})

describe('the fan streaks say where the air goes', () => {
  it('point the way it blows, with a tail that fades behind them', () => {
    for (const [frame, way] of [[10, 1], [80, 1], [130, -1], [200, -1]] as const) {
      const air = fanAt(frame)
      const found = heads(air)
      expect(found.length).toBeGreaterThan(8)
      for (const head of found) expect(head.way, `frame ${frame}`).toBe(way)
      // Along one streak in the middle of the field, from the body to the end of the tail.
      const { x } = found[4]
      const tail = [1, 4, 7, 10].map((back) => air(x - way * back, LANE_Y))
      expect(tail[0]).toBeGreaterThan(tail[1])
      expect(tail[1]).toBeGreaterThan(tail[2])
      expect(tail[2]).toBeGreaterThan(0)
    }
  })

  it('hang dimmed in the still time, and turn round in its last quarter of a second', () => {
    const blowing = heads(fanAt(80))[0].strength
    for (const [still, way] of [[90, 1], [210, -1]] as const) {
      const first = fanAt(still)
      const later = fanAt(still + 14)
      for (let y = 16; y < 32; y++) for (let x = LEFT; x < RIGHT; x++) expect(later(x, y)).toBe(first(x, y))
      const { strength: dimmed } = heads(first)[0]
      for (const head of heads(first)) {
        expect(head.way).toBe(way)
        expect(head.strength).toBeLessThan(blowing / 2)
      }
      for (const frame of [still + 15, still + 29]) {
        for (const head of heads(fanAt(frame))) {
          expect(head.way, `frame ${frame}`).toBe(-way)
          expect(head.strength).toBeGreaterThan(dimmed)
          expect(head.strength).toBeLessThan(blowing)
        }
      }
    }
  })

  it('have a dark line beside the pale one, so they show on pale ground and on dark', () => {
    const pale = fanAt(10)
    const dark = airAt(MAP, 10, INK.steelDeep)
    for (const { x } of heads(pale)) {
      expect(pale(x, LANE_Y)).toBeGreaterThan(0.8)
      expect(dark(x - 2, LANE_Y + 1)).toBeGreaterThan(0.5)
    }
  })
})

describe('the updraft streaks', () => {
  const UP = parseLevel(['....', '.^^.', 'S..F', '####'])
  it('point up and rise one pixel a frame, inside the field', () => {
    const before = airAt(UP, 50)
    const after = airAt(UP, 51)
    let drawn = 0
    for (let x = 16; x < 48; x++) {
      for (let y = 17; y < 32; y++) {
        expect(after(x, y - 1), `${x},${y}`).toBe(before(x, y))
        if (before(x, y) > 0) drawn += 1
      }
    }
    expect(drawn).toBeGreaterThan(10)
    for (let y = 16; y < 32; y++) for (const x of [15, 48]) expect(before(x, y)).toBe(0)
    // The widest row of a head lies below its narrower one.
    let headsSeen = 0
    for (let frame = 0; frame < PERIOD; frame++) {
      const air = airAt(UP, frame)
      if (air(20 - 2, 24) === 0) continue
      headsSeen += 1
      expect([air(20 - 1, 23) > 0, air(20 - 2, 23), air(20, 22) > 0, air(20 - 1, 25)]).toEqual([true, 0, true, 0])
    }
    expect(headsSeen).toBe(1)
  })
})
