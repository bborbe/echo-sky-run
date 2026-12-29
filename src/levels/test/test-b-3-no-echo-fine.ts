// B-3's fine no-Echo search, kept out of the nightly: inputs of 1, 2 and 6 frames with the sprint
// meter kept full, on the rows with every saw removed (BLADE_FREE_ROWS: the search key has no beat),
// run by hand one step and size at a time (`npm run no-echo-fine-b3 -- <1..6> <small|super>`), and
// stored here with the checksum of the room, the rules, the constants and the search settings. The
// fast test test-b-3-no-echo-fine.test.ts fails when any of them changes.
//
// What the checksum covers: LEVEL_ROWS; the room's effective rules (flagRules minus gateCues, the
// cable/flash/sound cue only, plus the boss a level resolves, none here); the physics constants
// (src/physics/constants.ts), the water constants (src/game/forces.ts), the invulnerability constant
// (src/game/power.ts) and the enemy constants (src/game/enemies.ts); the search options (FINE_SEARCH,
// one object the tool and the checksum both read); the seeds (to two decimals: the small seed on the
// Super flag stands two tiles right of it, so step 5's small search is small); the step targets (the
// next flag's column for steps 1-5, the bell for step 6); and the blade-free rows (the searches run
// with every saw removed). No fingerprint of the source code: the simulation code itself is watched
// by the nightly searches and the seeded runs, which run on every change.
//
// A search that stops at its limit is no proof: only a frontier that emptied counts.
//
// Part 1 is variant C now (gear 18, gate 19, no saws, boards at (19,12) and (17-18,9)), part 3 has the
// rock at cols 80-81 rows 6-10 and part 5 is K3 (rows 9-14, cols 102-129): the whole-row checksum is
// recomputed (5d71ba90...), and the stored numbers of steps 1, 3 and 5 were re-measured on the changed
// rows (the nightly 6-frame ones and the fine ones; the fine limit is 8,000,000 states now: step 3
// small stopped at the old 2,000,000 limit, which is not a proof). K3's blade is cols 117-119 rows
// 9-11 (the old 3x3 ceiling box, as the saw fairness rule requires).
//
// Step 4's belt is only at col 97 now (95 and 96 plain floor: the list-after-player repair so a held
// jump keeps the ride): its two coarse numbers were re-measured on the changed rows (314,186 small /
// 796,032 Super). The other steps' numbers were measured before that tile change; their rooms are
// away from cols 95-97 and did not change, but the whole-row checksum was recomputed. B-3 also
// declares `echoStillBelowPxF: 1` now (a ghost placed below 1 px/f stands still): the no-Echo search
// never presses C, so its numbers stand; the checksum covers the rule.

import { createHash } from 'node:crypto'
import { flagRules } from '../level-rules.ts'
import { createBossFor } from '../boss-for.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-3.level.ts'
import * as PHYSICS from '../../physics/constants.ts'
import * as FORCES from '../../game/forces.ts'
import * as POWER from '../../game/power.ts'
import * as ENEMIES from '../../game/enemies.ts'
import { noEchoWorld, startsAtFlag } from '../../toolkit/no-echo-ways.ts'

/** The rows the searches run on: every saw blade removed (the kindest case; the key has no beat). */
export const BLADE_FREE_ROWS: readonly string[] = LEVEL_ROWS.map((r) => r.replace(/z/g, '.'))

/** The fine search's options, one object the tool and the checksum both read. */
export const FINE_SEARCH = {
  holds: [1, 2, 6] as readonly number[],
  fullMeter: true,
  keyMeter: false,
  keyEnemiesInKey: false,
  followDeaths: false,
  maxFrames: 400,
  maxStates: 8_000_000,
  maxMs: 25 * 60_000,
  seeds: 'startsAtFlag with the Super-flag shift: standing and already moving at walk speed, meter empty and full; the small seed two tiles right of the Super flag',
  target: 'steps 1-5: the respawn at the next flag (step 3 by the at-height flag rule); step 6: the bell (goalReached)',
  blades: 'removed (z -> .)',
} as const

/** The fine search's move lengths: 1, 2 and 6 frames, so taps and releases off the 6-frame grid exist. */
export const FINE_HOLDS: readonly number[] = FINE_SEARCH.holds

/** The options object the fine command runs with, built from FINE_SEARCH. */
export function fineOptions(holds: readonly number[] = FINE_SEARCH.holds): {
  keyEnemies: () => boolean
  keyMeter: boolean
  fullMeter: boolean
  followDeaths: boolean
  holdFrames: readonly number[]
  maxStates: number
  maxMs: number
  maxFrames: number
} {
  return {
    keyEnemies: () => false,
    keyMeter: FINE_SEARCH.keyMeter,
    fullMeter: FINE_SEARCH.fullMeter,
    followDeaths: FINE_SEARCH.followDeaths,
    holdFrames: holds,
    maxStates: FINE_SEARCH.maxStates,
    maxMs: FINE_SEARCH.maxMs,
    maxFrames: FINE_SEARCH.maxFrames,
  }
}

/** The rule fields the sim runs on (flagRules minus gateCues, the cable and sound cue only), plus the boss a level resolves (its `bossId` when declared). */
export function effectiveRules(meta: typeof LEVEL_META): Record<string, unknown> {
  const { gateCues: _gateCues, ...rest } = flagRules(meta as never)
  const boss = createBossFor(meta as never) ?? null
  const bossWord = boss !== null ? String((meta as { bossId?: string }).bossId ?? 'boss') : null
  return { ...rest, boss: bossWord }
}

/** The number, string, boolean and primitive-array constants a module exports (functions and objects are skipped). */
function constantFingerprint(mod: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(mod).sort()) {
    const v = mod[key]
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') out[key] = v
    else if (Array.isArray(v) && v.every((e) => typeof e === 'number' || typeof e === 'string')) out[key] = v
  }
  return out
}

/** The seed player states, as the search sees them (two decimals; the small seed on the Super flag stands two tiles right). */
export function seedSignature(rows: readonly string[], meta: typeof LEVEL_META): string {
  const w = noEchoWorld(rows, flagRules(meta as never), [])
  const parts: string[] = []
  for (let room = 0; room < 6; room++) {
    for (const big of [false, true]) {
      const starts = startsAtFlag(w, room, big, true)
      parts.push(`r${room}${big ? 'B' : 's'}:` + starts.map((st) => `${st.player.x.toFixed(2)},${st.player.y.toFixed(2)},${st.player.vx.toFixed(2)},${st.player.meter},${st.power}`).join('|'))
    }
  }
  return parts.join(';')
}

/** The step targets: the next flag's column for steps 1-5, the bell for step 6. */
export function targetSignature(rows: readonly string[], meta: typeof LEVEL_META): string {
  const w = noEchoWorld(rows, flagRules(meta as never), [])
  const parts: string[] = []
  for (let room = 0; room < 6; room++) {
    const next = w.starts[room + 1]
    parts.push(`t${room}:${next === undefined ? 'bell' : next}`)
  }
  return parts.join(';')
}

/** Everything the fine results depend on, one field per group: the rows are hashed beside these. */
export interface ChecksumParts {
  rules: Record<string, unknown>
  physics: Record<string, unknown>
  forces: Record<string, unknown>
  power: Record<string, unknown>
  enemies: Record<string, unknown>
  settings: Record<string, unknown>
  seeds: string
  targets: string
  blades: string
}

export function checksumParts(rows: readonly string[], meta: typeof LEVEL_META): ChecksumParts {
  return {
    rules: effectiveRules(meta),
    physics: constantFingerprint(PHYSICS as unknown as Record<string, unknown>),
    forces: constantFingerprint(FORCES as unknown as Record<string, unknown>),
    power: constantFingerprint(POWER as unknown as Record<string, unknown>),
    enemies: constantFingerprint(ENEMIES as unknown as Record<string, unknown>),
    settings: FINE_SEARCH as unknown as Record<string, unknown>,
    seeds: seedSignature(rows, meta),
    targets: targetSignature(rows, meta),
    blades: FINE_SEARCH.blades,
  }
}

/** The checksum of everything the fine results depend on; `overrides` lets a test change one group and see another checksum. */
export function fineChecksum(rows: readonly string[], meta: typeof LEVEL_META, overrides?: Partial<ChecksumParts>): string {
  const parts = { ...checksumParts(rows, meta), ...(overrides ?? {}) }
  return createHash('sha256')
    .update(rows.join('\n'))
    .update('\n')
    .update(JSON.stringify(parts))
    .digest('hex')
}

export const FINE_VERDICT = 'frontier empty, nothing found'

export interface FineResult {
  readonly states: number
  readonly found: boolean
  readonly verdict: string
  readonly holds: string
}

/**
 * The coarse 6-frame search (the nightly's inputs) for the steps and sizes too big for the nightly
 * (more than 10 minutes at 450 states a second): measured on the laptop on 2026-12-29 on
 * BLADE_FREE_ROWS, full meter, the Super-flag shift, the step targets above. All exhausted, nothing
 * found.
 */
export const COARSE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 1 small': { states: 243949, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 1 Super': { states: 221001, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 3 small': { states: 706225, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 3 Super': { states: 612821, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 4 small': { states: 314186, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 4 Super': { states: 796032, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 6 small': { states: 284967, found: false, verdict: FINE_VERDICT, holds: '6' },
}

/** The nightly's own searches (they run in the slow tier, one per file): kept here for the list. */
export const NIGHTLY_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 small': { states: 216492, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 2 Super': { states: 192625, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 5 small': { states: 184165, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 5 Super': { states: 87108, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 6 Super': { states: 250287, found: false, verdict: FINE_VERDICT, holds: '6' },
}

/** The fine (1, 2 and 6 frame) results, filled by running `npm run no-echo-fine-b3` by hand, one step and size at a time. */
export const FINE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 small': { states: 711517, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 2 Super': { states: 643940, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 small': { states: 2292357, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 Super': { states: 2054056, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 1 small': { states: 800322, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 1 Super': { states: 712887, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 small': { states: 652462, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 Super': { states: 304560, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 6 Super': { states: 826980, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

export const FINE_CHECKSUM = '5d71ba9058c1d98a51447d906d91120fcc870d56b9576d8e6cdc608106e08480'
