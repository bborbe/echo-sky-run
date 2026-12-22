import { describe, expect, it } from 'vitest'
import { isOneWay, isRigging, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import { CAMERA_REST_LINE_Y } from '../render/camera.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import type { RuleMeta } from './level-rules.ts'
import { rowsFor } from './resolve.ts'
import { TEST_ROOMS } from './test-rooms.ts'

// The view shows nine rows above the feet of a standing Pip, and stops at the map's top row. A map whose
// highest deck is closer to that row leaves him at the top edge of the screen (operator, 2026-12: "I've
// reached the top of the screen. The viewport does not move higher.").

const ROWS_ABOVE = CAMERA_REST_LINE_Y / TILE

/**
 * The row of the highest place Pip can stand on or hang from: the top of a solid, a one-way tile, a net or
 * a piece of cargo at the highest point of its path. A wall that reaches the top row goes on above the map,
 * so it has no top.
 */
function highestSurface(rows: readonly string[], cargo: RuleMeta['cargo'] = []): number {
  const map = parseLevel(rows)
  let highest = map.rows
  for (let col = 0; col < map.cols; col++) {
    for (let row = 0; row < highest; row++) {
      const ch = tileAt(map, col, row)
      if (isSolid(ch) ? row > 0 && !isSolid(tileAt(map, col, row - 1)) : isOneWay(ch) || isRigging(ch)) highest = row
    }
  }
  for (const c of cargo) {
    highest = Math.min(highest, c.row, c.look !== 'ship' && c.path.axis === 'y' ? c.row + c.path.tiles : c.row)
  }
  return highest
}

/** Harbour maps with less, their highest surface's row, and why they may stay so. A new map does not belong here. */
const KNOWN: ReadonlyMap<string, { readonly row: number; readonly why: string }> = new Map([
  ['test-crate-crab', { row: 6, why: 'older room, one view tall: from its pallets a jump stays a row below the top edge, and only a sprint jump touches it' }],
  ['test-harbour', { row: 6, why: 'the kit’s showcase, one view tall: from its pallets a jump stays a row below the top edge, and only a sprint jump touches it' }],
  ['test-hook-gull', { row: 6, why: 'older room, one view tall: from its pallets a jump stays a row below the top edge, and only a sprint jump touches it' }],
  ['test-cargo', { row: 4, why: 'older room, one view tall: its way leads over the quay at row 6, and he can also stand on the hoist at row 4' }],
  ['test-rising', { row: -6.5, why: 'a roofed shed: its way leads under the roof while the container is pulled up out of the map; he can ride it up, seldom' }],
])

const HARBOUR = [
  ...LEVEL_CATALOGUE.map((level) => ({ ...level, rows: rowsFor(level.id) ?? [] })),
  ...TEST_ROOMS,
].filter((level) => level.artKit?.name === 'brasswater-harbour')

describe('open sky over the highest place in a harbour map', () => {
  it('finds the harbour maps', () => {
    expect(HARBOUR.length).toBeGreaterThanOrEqual(8)
    for (const id of KNOWN.keys()) expect(HARBOUR.map((level) => level.id)).toContain(id)
  })

  it.each(HARBOUR.map((level) => [level.id, level] as const))('%s', (id, level) => {
    const row = highestSurface(level.rows, level.cargo)
    const known = KNOWN.get(id)
    if (known === undefined) expect(row, `${ROWS_ABOVE} rows above the highest surface`).toBeGreaterThanOrEqual(ROWS_ABOVE)
    else expect(row, 'the known exception is out of date').toBe(known.row)
  })

  it('sees each kind of surface, and no top on a wall that leaves the map', () => {
    const open = ['......', '......', '......', '......', '######']
    const at = (row: number, ch: string): string[] => open.map((r, i) => (i === row ? `..${ch}...` : r))
    expect(highestSurface(open)).toBe(4)
    for (const ch of ['#', '=', 'R', '?']) expect(highestSurface(at(2, ch)), ch).toBe(2)
    expect(highestSurface(open.map((r) => `#${r.slice(1)}`))).toBe(4)
    const lift = { look: 'pallet', col: 1, row: 3, cols: 2, rows: 1, path: { axis: 'y', tiles: -2, speed: 1, holdF: 9 } } as const
    expect(highestSurface(open, [lift])).toBe(1)
    expect(highestSurface(open, [{ ...lift, path: { ...lift.path, axis: 'x' } }])).toBe(3)
  })
})
