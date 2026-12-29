// Shared pieces of B-2's no-Echo slow tests (one file per step, so the nightly's slow shards spread
// them): the world, the step's exit target, the nightly search (a search over sampled inputs and
// rounded states: inputs of 6 frames, the sprint meter kept full) and the seed assertion. See
// src/toolkit/no-echo-ways.ts for the search itself.
//
// The nightly search is the one that was green on ce466225 (6-frame inputs) with the full sprint
// meter, and each step must empty its frontier within 8 minutes on GitHub (450 states a second is
// the measured rate, so about 216,000 states): step 3 is the biggest at 260,913 / 224,898 states
// (about 10 and 8.3 minutes, a factor of two under the 20-minute test limit). Step 6 Super (535,751
// states) is too big for the nightly: its full search is the stored one in test-b-2-no-echo-fine.ts.
// The finer search (inputs of 1, 2 and 6 frames) is the by-hand command `npm run no-echo-fine`,
// stored with the level's checksum in test-b-2-no-echo-fine.ts.

import { expect } from 'vitest'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-2.level.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag, type NoEchoWorld, type SearchNoEchoResult } from '../../toolkit/no-echo-ways.ts'

export const rules = flagRules(LEVEL_META as never)
export const world = noEchoWorld(LEVEL_ROWS, rules, [])
/** The nightly search's move length: 6 frames. The fine search (1, 2 and 6 frames) is `npm run no-echo-fine`. */
export const HOLDS: readonly number[] = [6]
export const MAX_STATES = 2_000_000
/** The search's own wall-clock limit: 18 minutes, a factor of two under the test's 20-minute timeout. */
export const MAX_MS = 18 * 60_000
export const MAX_FRAMES = 400

/** The step's exit: the next flag claimed (the respawn moved to it), or the bell in step 7. */
export function targetFor(w: NoEchoWorld, room: number): (s: { respawn: { x: number }; goalReached: boolean }) => boolean {
  const next = w.starts[room + 1]
  return next === undefined ? (s) => s.goalReached : (s) => s.respawn.x >= next * TILE
}

/**
 * The step's search: from the step's start (the map's spawn for step 1, its flag for the others), the
 * Echo key never pressed, on the populated map (the Dream-Eater patrols its deck), every door's open
 * bit in the state key, inputs of 6 frames at every expansion, the sprint meter kept full for the
 * whole search (more than the game allows, so it can only find more ways). The enemies are simulated
 * but not in the key: the eater's patrol phase multiplied step 6's state space past what the slow
 * tier can exhaust (step 6 big with the eater keyed: over 2,000,000 states in 20 moves). It is a
 * search over sampled inputs and rounded states.
 */
export function stepSearch(w: NoEchoWorld, room: number, big: boolean): SearchNoEchoResult {
  return searchNoEcho({
    starts: startsAtFlag(w, room, big),
    target: targetFor(w, room),
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames: HOLDS,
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
