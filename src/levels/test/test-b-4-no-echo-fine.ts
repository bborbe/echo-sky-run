// B-4's fine no-Echo search, kept out of the nightly: inputs of 1, 2 and 6 frames with the sprint
// meter kept full, run by hand one step and size at a time
// (`npm run no-echo-fine-b4 -- <step> <small|super>`), and stored here with the states, the commit it
// ran on and the checksum of the room, the rules, the constants and the search settings. The fast
// test test-b-4-no-echo-fine.test.ts fails when any of them changes, so whoever changes the room runs
// the fine search again and stores the new results.
//
// The nightly tests run the coarser search (6-frame inputs, the same full meter): its numbers live in
// the slow tests and in the nightly log. Steps 2, 4 and 5 Super are too big for the nightly and are
// stored here with their 6-frame results (NIGHTLY_STORED); step 2 Super also passes the fine search's
// 2,000,000 state cap (2,000,001 states, unfinished), so that search shows nothing: the 6-frame
// blade-free search (218,386 states, frontier empty) and its holding test are what we rely on.
//
// Searches with all blades removed (the review's point 5: the searches forget the beat, so an empty
// result with blades in is weak proof) are stored too: the 6-frame results for steps 2..5, small and
// Super (BLADE_FREE_RESULTS; step 3 has one search, because flag 85 makes Pip Super on frame 1), and
// step 2 Super with the fine 1, 2 and 6 frame inputs (BLADE_FREE_FINE).
//
// What the checksum covers: LEVEL_ROWS; the room's effective rules (flagRules minus gateCues, the
// cable/flash/sound cue only, plus the boss a level resolves, none here); the physics constants
// (src/physics/constants.ts), the forces and blade constants (src/game/forces.ts), the invulnerability
// constant (src/game/power.ts), the enemy constants (src/game/enemies.ts) and the gate constants
// (src/game/switches.ts); the search options built from the values really used (FINE_SEARCH); and the
// seeds and targets the search actually starts from and reaches for.
//
// Where the numbers come from: the steps were measured on the laptop on 2026-12-29 on the rows and
// machine fields of b67622a3 (the merged B-2 branch with the B-4 room and its two settings). The
// blade-free searches were measured in the same round on the same rows. The later `pairedLatch` rule
// (gates 143 and 145 change together) cannot fire in a search without the Echo key (a gear is only
// pressed while Pip stands on it, five tiles from the latching gate), and the drawing-only fields are
// not read by the sim, so those numbers still count; the checksum was recomputed for the wider groups.

import { createHash } from 'node:crypto'
import { flagRules } from '../level-rules.ts'
import { createBossFor } from '../boss-for.ts'
import { LEVEL_META } from './test-b-4.level.ts'
import * as PHYSICS from '../../physics/constants.ts'
import * as FORCES from '../../game/forces.ts'
import * as POWER from '../../game/power.ts'
import * as ENEMIES from '../../game/enemies.ts'
import * as SWITCHES from '../../game/switches.ts'
import { noEchoWorld, startsAtFlag } from '../../toolkit/no-echo-ways.ts'

/** The fine search's options, one object the tool and the checksum both read. */
export const FINE_SEARCH = {
  holds: [1, 2, 6] as readonly number[],
  fullMeter: true,
  keyMeter: false,
  keyEnemiesInKey: false,
  followDeaths: false,
  maxFrames: 400,
  maxStates: 2_000_000,
  maxMs: 25 * 60_000,
  seeds: 'startsAtFlag: standing and already moving at walk speed, meter empty and full',
  target: 'steps 2-4: the respawn at the next flag; step 5: the bell (goalReached)',
} as const

/** The fine search's move lengths: 1, 2 and 6 frames, so taps and releases off the 6-frame grid exist. */
export const FINE_HOLDS: readonly number[] = FINE_SEARCH.holds

/** The commit the fine results below were measured on. */
export const FINE_COMMIT = 'b67622a3'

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

/** The rule fields the sim runs on (flagRules minus gateCues, the cable and sound cue only), plus the boss a level resolves (none here). */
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

/** The seed player states, as the search sees them (two decimals: a walk seed's 2.25 px/f is not a whole number). */
export function seedSignature(rows: readonly string[], meta: typeof LEVEL_META): string {
  const w = noEchoWorld(rows, flagRules(meta as never), [])
  const parts: string[] = []
  for (let room = 0; room < 6; room++) {
    for (const big of [false, true]) {
      const starts = startsAtFlag(w, room, big)
      parts.push(`r${room}${big ? 'B' : 's'}:` + starts.map((st) => `${st.player.x.toFixed(2)},${st.player.y.toFixed(2)},${st.player.vx.toFixed(2)},${st.player.meter},${st.power}`).join('|'))
    }
  }
  return parts.join(';')
}

/** The step targets: the next flag's column, the bell for step 5. */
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
  gates: Record<string, unknown>
  settings: Record<string, unknown>
  seeds: string
  targets: string
}

export function checksumParts(rows: readonly string[], meta: typeof LEVEL_META): ChecksumParts {
  return {
    rules: effectiveRules(meta),
    physics: constantFingerprint(PHYSICS as unknown as Record<string, unknown>),
    forces: constantFingerprint(FORCES as unknown as Record<string, unknown>),
    power: constantFingerprint(POWER as unknown as Record<string, unknown>),
    enemies: constantFingerprint(ENEMIES as unknown as Record<string, unknown>),
    gates: constantFingerprint(SWITCHES as unknown as Record<string, unknown>),
    settings: FINE_SEARCH,
    seeds: seedSignature(rows, meta),
    targets: targetSignature(rows, meta),
  }
}

/**
 * The checksum of everything the fine results depend on: the rows, the effective rules, the physics,
 * forces, invulnerability, enemy and gate constants, the search options, the seeds and the targets.
 * `overrides` lets a test change one group and see another checksum.
 */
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
  /** The search's own move lengths: 1, 2 and 6 frames (fine) or 6 frames (the coarser nightly search). */
  readonly holds: string
}

/** Steps 2..5, small and Super: frontier empty, nothing found (the 1, 2 and 6 frame search). Step 3 has one search (flag 85 makes Pip Super on frame 1). */
export const FINE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 small': { states: 843251, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 Super': { states: 860169, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 small': { states: 558900, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 Super': { states: 1280419, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 small': { states: 489659, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 Super': { states: 1270501, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

/** The fine search's state cap: a step that passes it stops unfinished, never a pass. */
export const FINE_CAP_STATES = 2_000_000

/**
 * Step 2 Super passes the 2,000,000 state cap in the fine search (2,000,001 states, unfinished): that
 * search shows nothing. What we rely on is the 6-frame blade-free search (218,386 states, frontier
 * empty) and the holding test.
 */
export const FINE_CAP_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 Super': {
    states: 2000001,
    found: false,
    verdict: 'states cap reached (unfinished at 2,000,000 states) — shows nothing; rely on the 6-frame blade-free search (218,386 states) and its holding test',
    holds: '1, 2, 6',
  },
}

/** Steps 2, 4 and 5 Super with the coarser 6-frame search of the nightly: too big for it (679,066 / 359,392 / 394,794 states), stored here instead. */
export const NIGHTLY_STORED: Readonly<Record<string, FineResult>> = {
  'step 2 Super': { states: 679066, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 4 Super': { states: 359392, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 5 Super': { states: 394794, found: false, verdict: FINE_VERDICT, holds: '6' },
}

/** The blade-free searches (all blades removed), 6-frame inputs, the full sprint meter: steps 2..5, small and Super (step 3 one search: Super from flag 85). */
export const BLADE_FREE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 small': { states: 254048, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 2 Super': { states: 218386, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 3 Super': { states: 83358, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 4 small': { states: 166617, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 4 Super': { states: 128470, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 5 small': { states: 155564, found: false, verdict: FINE_VERDICT, holds: '6' },
  'step 5 Super': { states: 147551, found: false, verdict: FINE_VERDICT, holds: '6' },
}

/** Step 2 Super with all blades removed and the fine 1, 2 and 6 frame inputs. */
export const BLADE_FREE_FINE: Readonly<Record<string, FineResult>> = {
  'step 2 Super': { states: 743968, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

/** The checksum of LEVEL_ROWS and the machine fields the fine results above were measured on. */
export const FINE_CHECKSUM = 'bdb542ed21af8543449e3892438422510e79d7c82515ce6ce3e6e5917c7f8ad4'
