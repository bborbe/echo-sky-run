// The Clockmaker model's slow proofs (§ 5 points 1 to 4 of the concept page). Run with the slow
// project: `npx vitest run --project slow --fsModuleCache=false src/levels/test/test-clockmaker.slow.test.ts`.
//
//   1. Each room: the way through works in at least 6 of 10 cycle phases for a player who does the
//      right thing 0.6 s (36 f) late, small and big (4 rooms x 2 sizes x 10 phases).
//   2. Without the right ghost nobody reaches the key: 0 of 1,500 random runs per room, with the Echo
//      key allowed, and 0 of 1,500 with a ghost left at a place that is not the one he showed.
//   3. Standing still loses the room at every legal standing place: 0 of 100 standing runs per room,
//      small and big. (The frame-by-frame tells, the late clears and the ghostless attempts sit beside
//      them in the fast file.)
//   4. The watch-once fight sums to the goal (reported in the fast file; 53.4 s measured, the ways
//      between the rooms are not modelled).

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import {
  clockmakerField,
  key,
  playClockmaker,
  room1Plan,
  room2Plan,
  room3Plan,
  room4Plan,
  startClockmakerRoom,
} from './test-clockmaker-player.ts'
import { cmPlaceGhost, cmSearchStart, randomClockmakerRun } from '../../toolkit/clockmaker-search.ts'
import { CM_ROOM1, CM_ROOM2, CM_ROOM3, CM_ROOM4, type ClockmakerRoomId } from '../../boss/clockmaker.ts'

const ROOMS: readonly ClockmakerRoomId[] = [1, 2, 3, 4]
const PHASES = [0, 48, 96, 144, 192, 240, 288, 336, 384, 432] as const

/** The plan for a room acting 36 f (0.6 s) late after its first cue at or after the start phase. */
function latePlan(room: ClockmakerRoomId, phase: number): (sim: SimState, f: number) => SimInput | null {
  const late = phase + 36
  if (room === 1) {
    const cycle = late <= 180 ? 0 : 1
    return room1Plan({ actAt: 216, actCycle: cycle })
  }
  if (room === 2) {
    const cycle = late <= 240 ? 0 : 1
    return room2Plan({ actAt: 276, actCycle: cycle })
  }
  if (room === 3) {
    // 36 f late misses the 242 low pass: the next pickup pass is 322 (the room's exception).
    const cycle = phase <= 242 ? 0 : 1
    return room3Plan({ placeAt: 322, actCycle: cycle })
  }
  const cycle = late <= 180 ? 0 : 1
  return room4Plan({ actAt: 216, actCycle: cycle })
}

describe('§ 5 point 1: the way through works in at least 6 of 10 cycle phases, 0.6 s late, small and big', () => {
  it('4 rooms x 2 sizes x 10 phases', () => {
    for (const room of ROOMS) {
      for (const grown of [false, true]) {
        let wins = 0
        for (const phase of PHASES) {
          const sim = startClockmakerRoom(room, grown, phase)
          const r = playClockmaker(sim, latePlan(room, phase), { cap: 2800 })
          if (r.won && r.deaths === 0) wins += 1
        }
        console.log(`CLOCKMAKER slow point 1 room ${room} (${grown ? 'grown' : 'small'}): ${wins} of ${PHASES.length} phases win`)
        expect(wins, `room ${room} grown ${grown}: at least 6 of 10 phases`).toBeGreaterThanOrEqual(6)
      }
    }
  }, 900_000)
})

describe('§ 5 point 2: without the right ghost nobody reaches the key (0 of 1,500 random runs per room)', () => {
  const WRONG: Record<ClockmakerRoomId, { x: number; y: number }> = {
    1: { x: 200, y: 170 },
    2: { x: 60, y: 150 },
    3: { x: 330, y: 120 },
    4: { x: 300, y: 100 },
  }
  it('1,500 random runs per room with the Echo key allowed: 0 wins', () => {
    for (const room of ROOMS) {
      let wins = 0
      for (let seed = 1; seed <= 1500; seed++) {
        if (randomClockmakerRun(room, false, seed, 960).won) wins += 1
      }
      console.log(`CLOCKMAKER slow point 2 room ${room}: ${wins} of 1,500 random runs win`)
      expect(wins, `room ${room}: no random run reaches the key without the right ghost`).toBe(0)
    }
  }, 900_000)

  it('1,500 random runs per room with a ghost left at a place that is not the one he showed: 0 wins', () => {
    for (const room of ROOMS) {
      const start = cmSearchStart(room, false)
      const placed = cmPlaceGhost(start, WRONG[room].x, WRONG[room].y)
      expect(placed, `room ${room}: the wrong-place ghost was placed`).toBe(true)
      let wins = 0
      for (let seed = 1; seed <= 1500; seed++) {
        if (randomClockmakerRun(room, false, seed, 960, start).won) wins += 1
      }
      console.log(`CLOCKMAKER slow point 2 room ${room}: wrong-place ghost at (${WRONG[room].x},${WRONG[room].y}), ${wins} of 1,500 random runs win`)
      expect(wins, `room ${room}: a ghost left at a wrong place never wins`).toBe(0)
    }
  }, 900_000)
})

describe('§ 5 point 3: standing still loses the room at every legal standing place (0 of 100 standing runs per room)', () => {
  it('100 standing runs per room, small and big, at legal standing places', () => {
    for (const room of ROOMS) {
      const spec = room === 1 ? CM_ROOM1 : room === 2 ? CM_ROOM2 : room === 3 ? CM_ROOM3 : CM_ROOM4
      const firstCol = room === 2 ? 1 : room === 4 ? 10 : 1
      const lastCol = room === 2 ? 7 : room === 4 ? 22 : spec.cols - 2
      for (const grown of [false, true]) {
        let wins = 0
        for (let i = 0; i < 100; i++) {
          const col = firstCol + (i % (lastCol - firstCol + 1))
          const sim = startClockmakerRoom(room, grown)
          const p = sim.player
          p.x = col * TILE
          p.y = (spec.rows - 2) * TILE - p.h
          p.vx = 0
          p.vy = 0
          p.grounded = true
          for (let f = 0; f < 3 * 480 && !sim.goalReached; f++) stepSim(sim, key(0))
          if (clockmakerField(sim).state.roomWon || sim.goalReached) wins += 1
        }
        console.log(`CLOCKMAKER slow point 3 room ${room} (${grown ? 'grown' : 'small'}): ${wins} of 100 standing runs win`)
        expect(wins, `room ${room} grown ${grown}: 0 of 100 standing runs win`).toBe(0)
      }
    }
  }, 900_000)
})
