// Shared by the Clockmaker's slow proof files (test-clockmaker-*.slow.test.ts). The proofs were one
// file; they are now one slow file per room and search group, so that vitest's shards can run them
// side by side. Env knobs for a small timing sample:
//   CM_RUNS (default 1500)  random runs per room, per size where it says small and big
//   CM_SEARCH (default 1500) search expansions per room
//   CM_STANDING (default 100) standing runs per room and size
//   CM_PHASES (default 10)   late-player phases per room and size
//
// The search (`src/toolkit/clockmaker-search.ts`) is the seeded random-key search with the Echo key
// enabled; its random jumps include coyote-time jumps, and the physics includes walls, the
// full-height barriers and the pit edges (where Codex found the ways the first checks missed).
//
// Named gaps. "Nothing beside the planned way" for a fox who may leave a ghost does not cover:
//   room 2, small fox, a win before cycle 295 (big is covered)
//   room 3, small fox, a win before cycle 150 (big is covered)
// The searches without a ghost cover both sizes from the start.

import type { SimInput, SimState } from '../../game/sim.ts'
import { room1Plan, room2Plan, room3Plan, room4Plan } from './test-clockmaker-player.ts'
import type { ClockmakerRoomId } from '../../boss/clockmaker.ts'

export const RUNS = Number(process.env.CM_RUNS ?? 20000)
// The known positive (old maps of 3d7756d7, beam 1200, no ghost): room 2 needed 3,761,295 expansions.
export const KNOWN_POSITIVE = 3_761_295
export const SEARCH_TARGET = Math.max(200_000, 20 * KNOWN_POSITIVE)
export const BEAM = Number(process.env.CM_BEAM ?? Math.ceil(SEARCH_TARGET / (960 * 12)))
export const STANDING = Number(process.env.CM_STANDING ?? 100)
export const PHASES = [0, 48, 96, 144, 192, 240, 288, 336, 384, 432] as const
export const PHASE_COUNT = Math.min(Number(process.env.CM_PHASES ?? 10), PHASES.length)
export const ROOMS: readonly ClockmakerRoomId[] = [1, 2, 3, 4]
export const SEARCH_LIMIT = 3_600_000
// The beams of the searches with the Echo key: wide enough that the search finds the planned way by
// itself. The search for other ways has the same width, or finding nothing would prove nothing.
export const ROOM2_BEAM = 6000
export const ROOM3_BEAM = 2000
export const ROOM3_BEAM_BIG = 8000
// Wrong ghost places: the ghost is left there at the start and no new ghost is placed. Room 4: the
// places are one pixel outside the duct mouth's right, top and bottom edges (and outside the duct wind,
// cols 1..8, rows 7..8), so a ghost left there is not pulled in, never moves and never reaches the lever. Room 3 has its own search below, with
// ghosts set by key presses.
export const WRONG_PLACES: Record<1 | 2 | 4, readonly (readonly [number, number])[]> = {
  1: [[200, 170], [200, 80], [410, 150]],
  2: [[60, 150], [200, 100], [400, 100]],
  4: [[179, 112], [160, 93], [160, 136]],
}
// The working seed beside each of room 4's three wrong places: one pixel inside the duct mouth's
// right, top and bottom edges (player coordinates, as WRONG_PLACES). Each is pulled into the slit.
export const WORKING_SEEDS: Record<1 | 2 | 4, readonly (readonly [number, number])[]> = {
  1: [],
  2: [],
  4: [[177, 112], [160, 94], [160, 135]],
}

/** The plan for a room acting 36 f (0.6 s) late after its first cue at or after the start phase. */
export function latePlan(room: ClockmakerRoomId, phase: number): (sim: SimState, f: number) => SimInput | null {
  const late = phase + 36
  if (room === 1) return room1Plan({ actAt: 216, actCycle: late <= 180 ? 0 : 1 })
  if (room === 2) return room2Plan({ actAt: 276, actCycle: late <= 240 ? 0 : 1 })
  if (room === 3) return room3Plan({ placeAt: 322, actCycle: phase <= 242 ? 0 : 1, warpDelay: 36 })
  return room4Plan({ actAt: 216 })
}
