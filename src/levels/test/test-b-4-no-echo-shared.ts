// Shared pieces of B-4's no-Echo slow tests (one file per step, so the nightly's slow shards spread
// them): the world, the step's exit target, the nightly search (a search over sampled inputs and
// rounded states: inputs of 6 frames, the sprint meter kept full) and the seed assertion. See
// src/toolkit/no-echo-ways.ts for the search itself.
//
// The nightly search uses 6-frame inputs with the full sprint meter. The finer search (inputs of 1, 2
// and 6 frames) is run by hand one step and size at a time and stored with the room's checksum in
// test-b-4-no-echo-fine.ts, whose fast test fails when the rows or machine fields change.

import { expect } from 'vitest'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-4.level.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag, type NoEchoWorld, type SearchNoEchoResult } from '../../toolkit/no-echo-ways.ts'
import type { SimState } from '../../game/sim.ts'

export const rules = flagRules(LEVEL_META as never)
export const world = noEchoWorld(LEVEL_ROWS, rules, [])
/** The nightly search's move length: 6 frames. The fine search (1, 2 and 6 frames) is stored in test-b-4-no-echo-fine.ts. */
export const HOLDS: readonly number[] = [6]
export const MAX_STATES = 2_000_000
/** The search's own wall-clock limit: 18 minutes, a factor of two under the test's 20-minute timeout. */
export const MAX_MS = 18 * 60_000
export const MAX_FRAMES = 400

/** The step's exit: the next flag claimed (the respawn moved to it), or the bell in the last step. */
export function targetFor(w: NoEchoWorld, room: number): (s: { respawn: { x: number }; goalReached: boolean }) => boolean {
  const next = w.starts[room + 1]
  return next === undefined ? (s) => s.goalReached : (s) => s.respawn.x >= next * TILE
}

/** The step's search: from the step's start (its flag), the Echo key never pressed, on the populated map, every door's open bit in the state key, inputs of `holds` frames at every expansion, the sprint meter kept full. */
export function stepSearch(w: NoEchoWorld, room: number, big: boolean, holds: readonly number[] = HOLDS): SearchNoEchoResult {
  return searchNoEcho({
    starts: startsAtFlag(w, room, big),
    target: targetFor(w, room),
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames: holds,
    maxStates: MAX_STATES,
    maxMs: MAX_MS,
    maxFrames: MAX_FRAMES,
  })
}

/**
 * The step's search with all blades removed (the review's point 5: the search's state key forgets the
 * beat, so a step with blades in is only weakly proved by an empty frontier). Removing the blades can
 * only make it easier for Pip, so an empty frontier here is the stronger result.
 */
export function bladeFreeStarts(w: NoEchoWorld, room: number, big: boolean): SimState[] {
  return startsAtFlag(w, room, big).map((s) => {
    ;(s as unknown as { forceZones: readonly unknown[] }).forceZones = s.forceZones.filter((z) => (z as { kind?: string }).kind !== 'saw-blade')
    return s
  })
}

export function bladeFreeSearch(w: NoEchoWorld, room: number, big: boolean, holds: readonly number[] = HOLDS): SearchNoEchoResult {
  return searchNoEcho({
    starts: bladeFreeStarts(w, room, big),
    target: targetFor(w, room),
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames: holds,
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
