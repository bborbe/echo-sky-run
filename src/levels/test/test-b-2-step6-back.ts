// B-2 step 6: the water right of the stone (157.2 beside the stone, 160, 162 and 165) and the way back
// to the bank, shared by the slow test and the fine command.
//
// A way back is counted only with zero deaths: the search asks its target before it rejects a dead
// state (a death can be a way out elsewhere), so the bank target itself says `deaths === 0` and
// `roomRestarts === 0`. A move that dies, respawns at the flag and lands within the same move is not
// a way back. The stream right of the stone (cols 159-166) ends in the open pit (cols 167-171): where
// no way back is found, the proof is that holding right carries him to the pit within a few seconds —
// nobody is shut in, he falls and starts again at the flag.
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { stepSim } from '../../game/sim.ts'
import { mk } from './test-b-2-route.ts'
import { searchNoEcho, type SearchNoEchoResult } from '../../toolkit/no-echo-ways.ts'

export const BACK_STARTS: readonly number[] = [157.2, 160, 162, 165]

const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** A sim at a water start: on step 6's flag (147), the cast spent (no boat), the meter full. */
export function backStart(col: number, big: boolean): any {
  const s = mk(147, big) as any
  s.field.airCharges = 0
  s.player.x = col * TILE
  s.player.y = 224 - s.player.h
  s.player.meter = 112
  for (let i = 0; i < 2; i++) stepSim(s, IDLE)
  return s
}

/** The bank target's numbers: the row he stands on and the last column his body may reach, with zero deaths and no room restart. */
export const BACK_TARGET = { zeroDeaths: true, zeroRoomRestarts: true, row: 14, maxCol: 153, bodyWidth: PLAYER_W } as const

/** The bank: grounded on row 14 at or left of col 152, with zero deaths and no room restart, Super stays Super. */
export function backTarget(big: boolean): (z: any) => boolean {
  const t = BACK_TARGET
  return (z) =>
    (!t.zeroDeaths || z.deaths === 0) &&
    (!t.zeroRoomRestarts || z.roomRestarts === 0) &&
    z.player.grounded &&
    Math.abs(z.player.y + z.player.h - t.row * TILE) < 0.1 &&
    z.player.x + t.bodyWidth <= t.maxCol * TILE &&
    (!big || z.power === 'super')
}

/** The way-back search from one start: no Echo key, the enemies simulated but not in the key, the meter kept full. */
export function backSearch(col: number, big: boolean, holdFrames: readonly number[], trace = false, maxMs = 18 * 60_000): SearchNoEchoResult {
  return searchNoEcho({
    starts: [backStart(col, big)],
    target: backTarget(big),
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames,
    trace,
    maxStates: 2_000_000,
    maxMs,
    maxFrames: 400,
  })
}

/**
 * The pit proof: from the start, holding right (no jump, no Echo, no sprint), he is carried over the
 * stream's end and falls into the open pit. Returns the frame he died on, or -1 if he did not die
 * within `maxFrames`.
 */
export function fallsToPit(col: number, big: boolean, maxFrames = 360): number {
  const s = backStart(col, big) as any
  for (let f = 0; f < maxFrames; f++) {
    stepSim(s, { ...IDLE, right: true })
    if (s.deaths > 0) return f
  }
  return -1
}
