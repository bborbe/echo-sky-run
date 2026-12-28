// Test room "THE THIRTEENTH HOUR" — the hidden bonus world's art kit on one screen, loaded from
// `?level=test-thirteenth-hour`.
//
// It is a look, not a mechanic: the room exists so the kit can be judged where it will be used, with
// small Pip, big Pip, an Echo, a lit and an unlit lamp, the Dream-Eater's two walk frames and its
// squash, its closing ring, one house and the bell tower stopped at 13 in front of it. Nothing needs
// more than a walk and one Echo; the ground is flat and safe.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal.
import type { ThirteenthHourKit } from '../art-kit.ts'

const COLS = 26
const ROWS = 16
/** The floor's top row. */
const FLOOR = 12

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  for (let row = FLOOR; row < ROWS; row++) for (let col = 0; col < COLS; col++) grid[row]![col] = '#'
  grid[FLOOR - 1]![1] = 'S'
  grid[FLOOR - 1]![24] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** Where each thing stands, for who takes its picture. */
export const PLACES = {
  lanternLit: 1.25,
  dreamEaterWalkA: 2.75,
  dreamEaterWalkB: 3.875,
  dreamEaterSquash: 5,
  dreamEaterAwake: 6.125,
  house: 7.25,
  lanternUnlit: 12.25,
  ring: { col: 14.5, row: 9.84, r: 11 },
  belltower: 15.25,
  snowpine: 22.5,
  floor: FLOOR,
} as const

const ART_KIT: ThirteenthHourKit = {
  name: 'thirteenth-hour',
  decor: [
    { kind: 'lantern', col: PLACES.lanternLit, floorRow: FLOOR, height: 40, lit: true },
    { kind: 'house', col: PLACES.house, floorRow: FLOOR, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    { kind: 'lantern', col: PLACES.lanternUnlit, floorRow: FLOOR, height: 40, lit: false },
    { kind: 'belltower', col: PLACES.belltower, floorRow: FLOOR, tiles: 4, height: 112 },
    { kind: 'snowpine', col: PLACES.snowpine, floorRow: FLOOR, height: 44 },
  ],
  shown: [
    { kind: 'dream-eater', look: 'walk-a', col: PLACES.dreamEaterWalkA, floorRow: FLOOR },
    { kind: 'dream-eater', look: 'walk-b', col: PLACES.dreamEaterWalkB, floorRow: FLOOR },
    { kind: 'dream-eater', look: 'squash', col: PLACES.dreamEaterSquash, floorRow: FLOOR },
    { kind: 'dream-eater', look: 'awake', col: PLACES.dreamEaterAwake, floorRow: FLOOR },
    { kind: 'ring', col: PLACES.ring.col, row: PLACES.ring.row, r: PLACES.ring.r },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-thirteenth-hour', name: 'THE THIRTEENTH HOUR', artKit: ART_KIT, music: 'thirteenth-hour' } as const
