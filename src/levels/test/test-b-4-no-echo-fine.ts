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
// 2,000,000 state cap, so its stored proof is the 6-frame result alone (FINE_CAP_RESULTS).
//
// What the checksum covers: LEVEL_ROWS; the room's effective rules (flagRules minus gateCues, the
// cable/flash/sound cue only, plus the boss a level resolves, none here); the physics constants
// (src/physics/constants.ts) and the enemy constants (src/game/enemies.ts); the search settings
// (holds, the options); and the seeds and targets the search actually starts from and reaches for.
//
// Where the numbers come from: the steps were measured on the laptop on 2026-12-29 on the rows and
// machine fields of b67622a3 (the merged B-2 branch with the B-4 room and its two settings).

import { createHash } from 'node:crypto'
import { flagRules } from '../level-rules.ts'
import { createBossFor } from '../boss-for.ts'
import { LEVEL_META } from './test-b-4.level.ts'
import * as PHYSICS from '../../physics/constants.ts'
import * as ENEMIES from '../../game/enemies.ts'
import { noEchoWorld, startsAtFlag } from '../../toolkit/no-echo-ways.ts'

/** The fine search's move lengths: 1, 2 and 6 frames, so taps and releases off the 6-frame grid exist. */
export const FINE_HOLDS: readonly number[] = [1, 2, 6]

/** The commit the fine results below were measured on. */
export const FINE_COMMIT = 'b67622a3'

/** The rule fields the sim runs on (flagRules minus gateCues, the cable and sound cue only), plus the boss a level resolves. */
export function effectiveRules(meta: typeof LEVEL_META): Record<string, unknown> {
  const { gateCues: _gateCues, ...rest } = flagRules(meta as never)
  const boss = createBossFor(meta as never) ?? null
  return { ...rest, boss: boss === null ? null : String((boss as { id?: string }).id ?? 'boss') }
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

/** The search settings the fine results were produced with. */
export const FINE_SETTINGS = {
  holds: '1, 2, 6',
  fullMeter: true,
  keyMeter: false,
  keyEnemies: 'none (the enemies are simulated, not in the state key)',
  followDeaths: false,
  maxFrames: 400,
  seeds: 'startsAtFlag: standing and already moving at walk speed, meter empty and full',
  target: 'steps 2-4: the respawn at the next flag; step 5: the bell (goalReached)',
} as const

/** The seed player states and the step targets, as the search sees them: a change to either changes the search. */
export function seedAndTargetSignature(rows: readonly string[], meta: typeof LEVEL_META): string {
  const w = noEchoWorld(rows, flagRules(meta as never), [])
  const parts: string[] = []
  for (let room = 0; room < 6; room++) {
    for (const big of [false, true]) {
      const starts = startsAtFlag(w, room, big)
      parts.push(`r${room}${big ? 'B' : 's'}:` + starts.map((st) => `${Math.round(st.player.x)},${Math.round(st.player.y)},${Math.round(st.player.vx)},${Math.round(st.player.meter)},${st.power}`).join('|'))
    }
    const next = w.starts[room + 1]
    parts.push(`t${room}:${next === undefined ? 'bell' : next}`)
  }
  return parts.join(';')
}

/**
 * The checksum of everything the fine results depend on: the rows, the effective rules, the physics
 * and enemy constants, the search settings, and the seeds and targets. A change to any of them needs
 * the fine search run again.
 */
export function fineChecksum(rows: readonly string[], meta: typeof LEVEL_META): string {
  return createHash('sha256')
    .update(rows.join('\n'))
    .update('\n')
    .update(
      JSON.stringify({
        rules: effectiveRules(meta),
        physics: constantFingerprint(PHYSICS as unknown as Record<string, unknown>),
        enemies: constantFingerprint(ENEMIES as unknown as Record<string, unknown>),
        settings: FINE_SETTINGS,
        seedsAndTargets: seedAndTargetSignature(rows, meta),
      }),
    )
    .digest('hex')
}

export const FINE_VERDICT = 'frontier empty, nothing found'

export interface FineResult {
  readonly states: number
  readonly verdict: string
  /** The search's own move lengths: 1, 2 and 6 frames (fine) or 6 frames (the coarser nightly search). */
  readonly holds: string
}

/** Steps 2..5, small and Super: frontier empty, nothing found (the 1, 2 and 6 frame search). */
export const FINE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 small': { states: 843251, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 small': { states: 860169, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 Super': { states: 860169, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 small': { states: 558900, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 Super': { states: 1280419, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 small': { states: 489659, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 Super': { states: 1270501, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

/** The fine search's state cap: a step that passes it stops unfinished, never a pass. */
export const FINE_CAP_STATES = 2_000_000

/** Step 2 Super passes the 2,000,000 state cap in the fine search: its stored proof is the 6-frame search (679,066 states, frontier empty). */
export const FINE_CAP_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 Super': { states: 2000001, verdict: 'states cap reached (unfinished at 2,000,000 states)', holds: '1, 2, 6' },
}

/** Steps 2, 4 and 5 Super with the coarser 6-frame search of the nightly: too big for it (679,066 / 359,392 / 394,794 states), stored here instead. */
export const NIGHTLY_STORED: Readonly<Record<string, FineResult>> = {
  'step 2 Super': { states: 679066, verdict: FINE_VERDICT, holds: '6' },
  'step 4 Super': { states: 359392, verdict: FINE_VERDICT, holds: '6' },
  'step 5 Super': { states: 394794, verdict: FINE_VERDICT, holds: '6' },
}

/** The checksum of LEVEL_ROWS and the machine fields the fine results above were measured on. */
export const FINE_CHECKSUM = 'eb8fdcf09c454025d028469003567634b8a4303d26521c85c0e0e87c48b39a62'
