/**
 * World 4's combination rule (goal SC2): every level names the earlier Echo properties it combines
 * (at least two, from the `EchoUse` vocabulary) and the one world 4 force it uses, and the named
 * combination is required — the level does not clear when a named property or force is removed.
 */

import { describe, expect, it } from 'vitest'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { ECHO_USES } from '../toolkit/level-spec.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_META, LEVEL_ROWS } from './level4-1.level.ts'
import { LEVEL_4_1_PROFILE } from './level4-1.route.ts'

/** Every Echo use that is not world 4's own force use. */
const EARLIER_ECHO_USES = ECHO_USES.filter((use) => use !== 'forces')
const FORCES = ['wind', 'water', 'conveyor', 'saw-blade'] as const

describe('world 4 level headers (SC2)', () => {
  it('4-1 declares at least two earlier Echo properties and exactly one world 4 force', () => {
    const meta = LEVEL_META as { combines?: readonly string[]; force?: string }
    expect(meta.combines?.length ?? 0).toBeGreaterThanOrEqual(2)
    for (const use of meta.combines ?? []) expect(EARLIER_ECHO_USES).toContain(use)
    expect(FORCES).toContain(meta.force)
  })
})

describe('world 4 level 4-1 combination is required (SC2)', () => {
  const profile = (over: Partial<LevelToolkitProfile>): LevelToolkitProfile => ({ ...LEVEL_4_1_PROFILE, ...over })

  it('clears with the named properties and force', () => {
    expect(runAutopilot(LEVEL_4_1_PROFILE).won).toBe(true)
  })

  it('fails when the momentum Echo is removed (a static Echo)', () => {
    expect(runAutopilot(profile({ rules: {} })).won).toBe(false)
  })

  it('fails when the wind is removed', () => {
    const noWind = LEVEL_ROWS.map((row) => row.replace(/A/g, '.'))
    expect(runAutopilot(profile({ rows: noWind })).won).toBe(false)
  })

  it('fails when the Echo platform is removed (no placement)', () => {
    expect(runAutopilot(LEVEL_4_1_PROFILE, { echoAtX: null }).won).toBe(false)
  })
})
