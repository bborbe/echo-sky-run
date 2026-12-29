// Shared pieces of B-2's no-Echo slow proofs (one file per step, so the nightly's slow shards spread
// them): the world, the step's exit target, the search and the seed assertion. See
// src/toolkit/no-echo-ways.ts for the search itself.

import { expect } from 'vitest'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-2.level.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag, type NoEchoWorld, type SearchNoEchoResult } from '../../toolkit/no-echo-ways.ts'

export const rules = flagRules(LEVEL_META as never)
export const world = noEchoWorld(LEVEL_ROWS, rules, [])
/** One move holds its input 6 frames (water drifts a fraction of a pixel a frame: a 1-frame move never crosses the 2 px state bucket). */
export const HOLD = 6
export const MAX_STATES = 2_000_000
export const MAX_MS = 15 * 60_000
export const MAX_FRAMES = 400

/** The step's exit: the next flag claimed (the respawn moved to it), or the bell in step 7. */
export function targetFor(w: NoEchoWorld, room: number): (s: { respawn: { x: number }; goalReached: boolean }) => boolean {
  const next = w.starts[room + 1]
  return next === undefined ? (s) => s.goalReached : (s) => s.respawn.x >= next * TILE
}

/**
 * The step's search: from the step's start (the map's spawn for step 1, its flag for the others), the
 * Echo key never pressed, on the populated map (the Dream-Eater patrols its deck), every door's open
 * bit in the state key. The enemies and the sprint meter are simulated but not in the key: the eater's
 * patrol phase and the meter's bands multiplied step 6's state space past what the slow tier can
 * exhaust (step 6 big, the eater keyed: over 2,000,000 states in 20 moves; the meter keyed: 829k
 * states small, over 2M big; neither keyed: 195k small, 536k big).
 */
export function stepSearch(w: NoEchoWorld, room: number, big: boolean): SearchNoEchoResult {
  return searchNoEcho({
    starts: startsAtFlag(w, room, big),
    target: targetFor(w, room),
    keyEnemies: () => false,
    keyMeter: false,
    holdFrames: HOLD,
    maxStates: MAX_STATES,
    maxMs: MAX_MS,
    maxFrames: MAX_FRAMES,
  })
}

/** Every seed of the step stands clear of solid ground on his floor, small and Super. */
export function expectSeedsClear(w: NoEchoWorld, room: number, label: string): void {
  for (const big of [false, true]) {
    const starts = startsAtFlag(w, room, big)
    expect(starts.length, `${label} ${big ? 'Super' : 'small'}: seeds`).toBeGreaterThan(0)
    for (const s of starts) {
      const p = s.player
      expect(overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, w.map), `${label} ${big ? 'Super' : 'small'}: seed at col ${p.x / TILE} overlaps solid`).toBe(false)
      expect(p.grounded, `${label} ${big ? 'Super' : 'small'}: seed stands on his floor`).toBe(true)
    }
  }
}
