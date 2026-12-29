// B-2's fine no-Echo search, kept out of the nightly: inputs of 1, 2 and 6 frames with the sprint
// meter kept full, run by hand one step and size at a time (`npm run no-echo-fine -- <step> <small|super>`,
// or `back <col> <size>` for the water right of step 6's stone), and stored here with the checksum
// of the room, the rules, the constants and the search settings. The fast test
// test-b-2-no-echo-fine.test.ts fails when any of them changes, so whoever changes the room runs the
// fine search again and stores the new results.
//
// The nightly tests run the coarser search (6-frame inputs, the same full meter): its numbers live in
// the slow tests and in the nightly log. Step 6 Super is too big for the nightly (535,751 states with
// 6-frame inputs, 1,908,784 fine); both its results are stored here, and the step 6 slow test keeps
// only small and the seeded runs with the Dream-Eater alive.
//
// What the checksum covers: LEVEL_ROWS; the room's effective rules (flagRules minus gateCues, the
// cable/flash/sound cue only, plus the boss a level resolves, none here); the physics constants
// (src/physics/constants.ts) and the enemy constants (src/game/enemies.ts); the search settings
// (holds, the options); and the seeds and targets the search actually starts from and reaches for
// (the seed player states of startsAtFlag and the next flag's column per step, the bell for step 7).
// No fingerprint of the source code: the simulation code itself is watched by the nightly searches
// and the seeded runs, which run on every change.
//
// Where the numbers come from: the 7 steps were measured on the laptop on 2026-12-29 with the rows
// and machine fields of 2f1faf0e (the accepted room, before the look fields artKit, music and
// gateCues were declared). The look fields do not change how the sim runs, the rows are unchanged,
// and the trace repair in no-echo-ways.ts (a traced hit never overwrites the parent of a known key
// and the walk back is bounded) touches the traced search only — the untraced search this command
// runs is unchanged — so those numbers still count. The step 6 water-back results were re-measured
// with the zero-death bank target (a way back is counted only with zero deaths: the earlier numbers
// counted dying and coming back at the flag): all eight starts, small and Super, find a way back
// with zero deaths.

import { createHash } from 'node:crypto'
import { flagRules } from '../level-rules.ts'
import { createBossFor } from '../boss-for.ts'
import { LEVEL_META } from './test-b-2.level.ts'
import * as PHYSICS from '../../physics/constants.ts'
import * as FORCES from '../../game/forces.ts'
import * as POWER from '../../game/power.ts'
import * as ENEMIES from '../../game/enemies.ts'
import { noEchoWorld, startsAtFlag } from '../../toolkit/no-echo-ways.ts'
import { BACK_STARTS, BACK_TARGET } from './test-b-2-step6-back.ts'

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
  target: 'steps 1-6: the respawn at the next flag; step 7: the bell (goalReached)',
} as const

/** The fine search's move lengths: 1, 2 and 6 frames, so taps and releases off the 6-frame grid exist. */
export const FINE_HOLDS: readonly number[] = FINE_SEARCH.holds

/** The options object the fine command and the back search run with, built from FINE_SEARCH. */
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

/** The seed player states, as the search sees them (two decimals: a walk seed's 2.25 px/f is not a whole number). */
export function seedSignature(rows: readonly string[], meta: typeof LEVEL_META): string {
  const w = noEchoWorld(rows, flagRules(meta as never), [])
  const parts: string[] = []
  for (let room = 0; room < 7; room++) {
    for (const big of [false, true]) {
      const starts = startsAtFlag(w, room, big)
      parts.push(`r${room}${big ? 'B' : 's'}:` + starts.map((st) => `${st.player.x.toFixed(2)},${st.player.y.toFixed(2)},${st.player.vx.toFixed(2)},${st.player.meter},${st.power}`).join('|'))
    }
  }
  return parts.join(';')
}

/** The step targets: the next flag's column, the bell for step 7. */
export function targetSignature(rows: readonly string[], meta: typeof LEVEL_META): string {
  const w = noEchoWorld(rows, flagRules(meta as never), [])
  const parts: string[] = []
  for (let room = 0; room < 7; room++) {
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
  back: { starts: readonly number[]; target: Record<string, unknown> }
}

export function checksumParts(rows: readonly string[], meta: typeof LEVEL_META): ChecksumParts {
  return {
    rules: effectiveRules(meta),
    physics: constantFingerprint(PHYSICS as unknown as Record<string, unknown>),
    forces: constantFingerprint(FORCES as unknown as Record<string, unknown>),
    power: constantFingerprint(POWER as unknown as Record<string, unknown>),
    enemies: constantFingerprint(ENEMIES as unknown as Record<string, unknown>),
    settings: FINE_SEARCH,
    seeds: seedSignature(rows, meta),
    targets: targetSignature(rows, meta),
    back: { starts: BACK_STARTS, target: BACK_TARGET },
  }
}

/**
 * The checksum of everything the fine results depend on: the rows, the effective rules, the physics,
 * water and enemy constants, the invulnerability constant, the search options, the seeds (to two
 * decimals), the step targets, and the back search's starts and bank target. A change to any of them
 * needs the fine search run again. `overrides` lets a test change one group and see another checksum.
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
export const BACK_VERDICT = 'found a way back to the bank'

export interface FineResult {
  readonly states: number
  /** The search's found flag: false for the steps (nothing found), true for the way back. */
  readonly found: boolean
  readonly verdict: string
  /** The search's own move lengths: 1, 2 and 6 frames (fine) or 6 frames (the coarser search). */
  readonly holds: string
}

/** The 7 steps, small and Super: frontier empty, nothing found (the 1, 2 and 6 frame search). */
export const FINE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 1 small': { states: 482375, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 1 Super': { states: 482327, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 2 small': { states: 284549, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 2 Super': { states: 273903, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 small': { states: 877215, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 Super': { states: 852640, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 small': { states: 461672, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 Super': { states: 427536, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 small': { states: 580947, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 Super': { states: 580947, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 6 small': { states: 691536, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 6 Super': { states: 1908784, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 7 small': { states: 191089, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 7 Super': { states: 189330, found: false, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

/** Step 6 Super with the coarser 6-frame search of the nightly: too big for it (535,751 states), stored here instead. */
export const STEP6_SUPER_COARSE: FineResult = { states: 535751, found: false, verdict: FINE_VERDICT, holds: '6' }

/**
 * Step 6 from the water right of the stone back to the bank, zero deaths: each start on its own, small
 * and Super (1, 2 and 6 frames). Re-measured with the zero-death bank target (the earlier numbers
 * counted dying and coming back at the flag as a way back).
 */
export const BACK_RESULTS: Readonly<Record<string, FineResult>> = {
  'col 157.2 small': { states: 7217, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 160 small': { states: 6173, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 162 small': { states: 20256, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 165 small': { states: 67762, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 157.2 Super': { states: 48678, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 160 Super': { states: 627869, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 162 Super': { states: 342148, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 165 Super': { states: 143678, found: true, verdict: BACK_VERDICT, holds: '1, 2, 6' },
}

/** The checksum of LEVEL_ROWS and the machine fields the fine results above were measured on. */
export const FINE_CHECKSUM = '0d1f3964490783805b3f91ada4591cc57fdc9313cdb5a77bcfa1a110593b4eb6'
