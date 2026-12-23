// The saw's picture is what the player times his step by, and a belt's arrowheads are how he reads which way
// it runs. Both are checked against the simulation, over their whole clocks.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { SAW_CUT_F, SAW_PERIOD_F, findForceZones, sawCutting } from '../game/forces.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { PROP_TILES, SAW_WARN_F, sawLook, type WorldState } from './world.ts'

const TILE = 16
/** Two tall saws of three tiles, and a belt each way: seven tiles, and one alone. */
const MAP = parseLevel(['................', '....z.....z.....', '....z.....z.....', 'S...z.....z....F', '>>>>>>>.>.<<<<<<'])
const SAW_COL = 4
const SAW_TOP = 1

/** What one tile looks like: the ink on each of its pixels, row by row. */
function paint(col: number, row: number, frames: number, reducedMotion = false): string[] {
  const pixels = Array.from({ length: TILE * TILE }, () => '')
  const target: Record<string, unknown> = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          const [cx, cy] = [px - col * TILE, py - row * TILE]
          expect(cx >= 0 && cx < TILE && cy >= 0 && cy < TILE, `${px},${py} lies in its own tile`).toBe(true)
          pixels[cy * TILE + cx] = String(target.fillStyle)
        }
      }
    },
  }
  const state = { map: MAP, frames, juice: { reducedMotion } } as unknown as WorldState
  PROP_TILES.get(MAP.tiles[row][col])!(target as unknown as CanvasRenderingContext2D, { x: col * TILE, floor: (row + 1) * TILE, wave: 0 }, () => {
    throw new Error('no sprite is needed')
  }, state, INK)
  return pixels
}

/** How wide the drawing of a tile is, from its middle. */
const reach = (pixels: readonly string[]): number =>
  Math.max(...pixels.map((ink, i) => (ink === '' ? 0 : Math.abs((i % TILE) + 0.5 - TILE / 2))))

describe('the saw', () => {
  it('shows the whole blade exactly on the frames a real step cuts', () => {
    const sim = createSim(MAP, { ...NO_ASSISTS, invincible: true })
    const seen = new Set<string>()
    for (let f = 0; f < 3 * SAW_PERIOD_F; f++) {
      sim.player.x = SAW_COL * TILE + 2
      sim.player.y = SAW_TOP * TILE + 20
      sim.player.vy = 0
      stepSim(sim, { ...NO_INPUT, echoPressed: false })
      for (const reducedMotion of [false, true]) {
        for (let row = SAW_TOP; row < SAW_TOP + 3; row++) {
          const pixels = paint(SAW_COL, row, sim.frames, reducedMotion)
          // Out it fills its tile from edge to edge; in, only the slit and the tips are left.
          expect(reach(pixels) > 7, `frame ${sim.frames}, row ${row}`).toBe(sim.forceHit)
          if (!sim.forceHit) expect(reach(pixels)).toBeLessThan(5)
        }
      }
      seen.add(sawLook(sim.frames))
    }
    expect([...seen].sort()).toEqual(['in', 'out', 'warning'])
  })

  it('runs every blade of a map on the one clock its picture reads', () => {
    const saws = findForceZones(MAP).filter((zone) => zone.kind === 'saw-blade')
    expect(saws).toHaveLength(6)
    for (const zone of saws) {
      for (let f = 0; f < 2 * SAW_PERIOD_F; f++) expect(sawLook(f) === 'out').toBe(sawCutting(zone, f))
    }
  })

  it('announces the cut for its last twenty frames: the lamp turns orange and the tips show', () => {
    const lamp = (f: number): boolean => paint(SAW_COL, SAW_TOP, f).includes(INK.amber)
    const tips = (f: number): boolean => paint(SAW_COL, SAW_TOP + 1, f).includes(INK.steelPale)
    expect(SAW_WARN_F).toBe(20)
    for (let f = SAW_CUT_F; f < SAW_PERIOD_F; f++) {
      const warns = f >= SAW_PERIOD_F - SAW_WARN_F
      expect([lamp(f), tips(f)], `frame ${f}`).toEqual([warns, warns])
    }
  })

  it('has one lamp, at the top of a tall one', () => {
    for (const f of [0, 80]) expect([0, 1, 2].map((i) => paint(SAW_COL, SAW_TOP + i, f).includes(INK.amber))).toEqual([true, false, false])
  })

  it('turns while it cuts, and stands still with reduced motion', () => {
    expect(paint(SAW_COL, 2, 5)).not.toEqual(paint(SAW_COL, 2, 15))
    expect(paint(SAW_COL, 2, 5, true)).toEqual(paint(SAW_COL, 2, 15, true))
  })
})

describe('the belt', () => {
  const ROW = 4
  const RIGHT = [0, 1, 2, 3, 4, 5, 6]
  const LEFT = [10, 11, 12, 13, 14, 15]
  /** The belt's pixels over several tiles, as one picture. */
  const strip = (cols: readonly number[], frames: number, reducedMotion = false): string[] => {
    const tiles = cols.map((col) => paint(col, ROW, frames, reducedMotion))
    return Array.from({ length: TILE }, (_, y) => tiles.map((t) => t.slice(y * TILE, (y + 1) * TILE).map((ink) => (ink === INK.steelPale ? '#' : '.')).join('')).join(''))
  }

  it('moves its arrowheads a pixel a frame, the way it carries Pip', () => {
    for (let f = 0; f < 60; f++) {
      const [r0, r1] = [strip(RIGHT, f), strip(RIGHT, f + 1)]
      const [l0, l1] = [strip(LEFT, f), strip(LEFT, f + 1)]
      for (let y = 0; y < TILE; y++) {
        expect(r1[y].slice(1)).toBe(r0[y].slice(0, -1))
        expect(l1[y].slice(0, -1)).toBe(l0[y].slice(1))
      }
    }
  })

  it('tells both directions apart in a still picture, on a single tile and with reduced motion too', () => {
    const right = strip([3], 0, true)
    const left = strip([12], 0, true)
    const tip = (rows: readonly string[]): number => rows[TILE / 2].indexOf('#')
    const end = (rows: readonly string[]): number => rows[TILE / 2 - 4].indexOf('#')
    expect(tip(right)).toBeGreaterThan(end(right))
    expect(tip(left)).toBeLessThan(end(left))
    expect(right.map((row) => [...row].reverse().join(''))).toEqual(left)
    for (let f = 0; f < 60; f++) {
      expect(strip(RIGHT, f, true)).toEqual(strip(RIGHT, 0, true))
      // One tile alone, between two gaps, never goes blank.
      expect(strip([8], f).join('')).toContain('#')
    }
  })
})

describe('no flashing', () => {
  it.each([['saw', SAW_COL, SAW_TOP], ['saw below its top', SAW_COL, SAW_TOP + 1], ['belt', 3, 4]] as const)('no pixel of the %s changes to and fro more than three times a second', (_, col, row) => {
    const seconds = 6
    const flips = new Array<number>(TILE * TILE).fill(0)
    let before = paint(col, row, 0)
    for (let f = 1; f <= seconds * 60; f++) {
      const now = paint(col, row, f)
      now.forEach((ink, i) => {
        if (ink !== before[i]) flips[i] += 1
      })
      before = now
    }
    expect(Math.max(...flips) / 2 / seconds).toBeLessThanOrEqual(3)
  })
})
