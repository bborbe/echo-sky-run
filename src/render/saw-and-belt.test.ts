// A belt's arrowheads are how the player reads which way it runs. They are checked against the simulation.
// The saw and the belt's pull have files of their own, `saw-picture.test.ts` and `belt-pull.test.ts`.

import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { PROP_TILES, type WorldState } from './world.ts'

const TILE = 16
/** A belt each way: seven tiles, and one alone. */
const MAP = parseLevel(['................', '................', '................', 'S..............F', '>>>>>>>.>.<<<<<<'])

/** What one tile looks like: the ink on each of its pixels, row by row. */
function paint(col: number, row: number, frames: number, reducedMotion = false): string[] {
  const pixels = Array.from({ length: TILE * TILE }, () => '')
  const target: Record<string, unknown> = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          const [cx, cy] = [px - col * TILE, py - row * TILE]
          if (cx < 0 || cx >= TILE || cy < 0 || cy >= TILE) throw new Error(`${px},${py} lies outside its own tile`)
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
  it.each([['belt', 3, 4]] as const)('no pixel of the %s changes to and fro more than three times a second', (_, col, row) => {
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
