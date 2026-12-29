// Shared pieces of B-3's no-Echo slow tests (one file per step and size, so the nightly's slow shards
// spread them): the world, the step's exit target, the nightly search (a search over sampled inputs
// and rounded states: inputs of 6 frames, the sprint meter kept full) and the seed assertion. See
// src/toolkit/no-echo-ways.ts for the search itself.
//
// The nightly search is the 6-frame search with the full sprint meter, run on BLADE_FREE_ROWS (the
// blades removed: the key has no beat). The numbers are in the step tests' output and the fine file.
// At 450 states a second a nightly file must stay under 10 minutes: the searches that fit run in the
// nightly, one search per file; the others are run by hand with the fine command (1, 2 and 6 frames)
// and stored with the level's checksum in test-b-3-no-echo-fine.ts. A search that stops at its limit
// is no proof: only a frontier that emptied counts.

import { expect } from 'vitest'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-3.level.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag, type NoEchoWorld, type SearchNoEchoResult } from '../../toolkit/no-echo-ways.ts'

export const rules = flagRules(LEVEL_META as never)
/**
 * The rows with every saw blade removed (the kindest case, as the design ran it): the search key does
 * not carry the blades' beat (noEchoKey), so "stand and wait until the blade is in" would be merged
 * away and an empty result would be weak proof while blades are in the room. The step searches and
 * the controls run on these rows; the room's own tiles are unchanged.
 */
export const BLADE_FREE_ROWS: readonly string[] = LEVEL_ROWS.map((r) => r.replace(/z/g, '.'))
export const world = noEchoWorld(BLADE_FREE_ROWS, rules, [])
/** The nightly search's move length: 6 frames. The fine search (1, 2 and 6 frames) is `npm run no-echo-fine-b3`. */
export const HOLDS: readonly number[] = [6]
export const MAX_STATES = 2_000_000
/** The search's own wall-clock limit: 18 minutes, a factor of two under the test's 20-minute timeout. */
export const MAX_MS = 18 * 60_000
export const MAX_FRAMES = 400

/** The step's exit: the next flag claimed (the respawn moved to it), or the bell in step 6. */
export function targetFor(w: NoEchoWorld, room: number): (s: { respawn: { x: number }; goalReached: boolean }) => boolean {
  const next = w.starts[room + 1]
  return next === undefined ? (s) => s.goalReached : (s) => s.respawn.x >= next * TILE
}

/**
 * The step's search: from the step's start (the map's spawn for step 1, its flag for the others), the
 * Echo key never pressed, on the populated map (the Dream-Eater patrols step 4's run-up), every door's
 * open bit in the state key, inputs of 6 frames at every expansion, the sprint meter kept full for the
 * whole search (more than the game allows, so it can only find more ways). The enemies are simulated
 * but not in the key. It is a search over sampled inputs and rounded states.
 */
export function stepSearch(w: NoEchoWorld, room: number, big: boolean): SearchNoEchoResult {
  return searchNoEcho({
    starts: startsAtFlag(w, room, big, true),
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
    const starts = startsAtFlag(w, room, big, true)
    expect(starts.length, `${label} ${big ? 'Super' : 'small'}: seeds`).toBeGreaterThan(0)
    for (const s of starts) {
      const p = s.player
      expect(overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, w.map), `${label} ${big ? 'Super' : 'small'}: seed at col ${p.x / TILE} overlaps solid`).toBe(false)
      expect(p.grounded, `${label} ${big ? 'Super' : 'small'}: seed stands on his floor`).toBe(true)
    }
  }
}
