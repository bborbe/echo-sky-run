// The steps of `test-cathedral` (3-4), each asked for a way past it without its idea: what is not there to help, what
// counts as the idea at work, and what counts as past.
import type { SimState } from '../../game/sim.ts'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import type { Without } from './cathedral-search.ts'
import { CATHEDRAL, LEVEL_ROWS } from './test-cathedral.level.ts'

const C = CATHEDRAL
const only = (keep: RegExp): readonly string[] => LEVEL_ROWS.map((row) => row.replace(/[pqjMG]/g, (ch) => (keep.test(ch) ? ch : '.')))
const never = (): boolean => false
const batsAwake = (sim: SimState): boolean => sim.enemies.enemies.length < 2 || sim.enemies.enemies.some((e) => e.batState !== 'hover')
const slimeAwake = (sim: SimState): boolean => sim.enemies.enemies.some((e) => e.slimeState !== 'rest')

/** The rows of step 3 with its own two bats and no other. */
const TWO_BATS = only(/G/).map((row, r) => (r === C.batRow - 1 ? `${row.slice(0, C.bat)}.${row.slice(C.bat + 1)}` : row))

export const WITHOUT = {
  /** The tower with no piston in it. There is a way with the warp and a full meter: see `cathedral-room.test.ts`. */
  pistons: { rows: only(/x/), floor: C.floor1, from: 1, to: C.towerLast, height: SMALL_H, warp: true, idea: never, past: (sim) => sim.player.x > (C.towerLast + 1) * TILE },
  /** The wall, with no warp. */
  wall: { rows: only(/j/), floor: C.floor2, from: C.pocket, to: C.pocket, height: SMALL_H, warp: false, idea: never, past: (sim) => sim.player.y > C.corridorFloor * TILE && sim.player.x >= sim.walls[0].x + sim.walls[0].w - 1e-6 },
  /** The gap, with the slime at home in it; the wall is left out, which only makes it easier. */
  slime: { rows: only(/M/), floor: C.floor2, from: C.pocket, to: C.sweepLast, height: SMALL_H, warp: true, idea: slimeAwake, past: (sim) => sim.player.x >= (C.slime + 1) * TILE },
  /** The bats' door, with neither bat drawn. */
  bats: { rows: TWO_BATS, floor: C.floor2, from: C.roomFirst, to: C.roomLast, height: SMALL_H, warp: true, idea: batsAwake, past: (sim) => sim.player.x >= (C.roomLast + 1) * TILE },
  /** The shutters, with no warp. */
  shutters: { rows: only(/x/), floor: C.hallFloor, from: C.hole, to: C.hallLast, height: SMALL_H, warp: false, idea: never, past: (sim) => sim.player.x >= (C.door + 1) * TILE },
} as const satisfies Record<string, Without>

export const asSuper = (w: Without): Without => ({ ...w, height: SUPER_H })
