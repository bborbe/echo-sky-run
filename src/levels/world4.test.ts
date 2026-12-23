/**
 * World 4's combination rule: every level names the earlier Echo use it builds on (from the `EchoUse` vocabulary) and
 * the world 4 forces it places, and each one is required: the level does not clear when one of them is taken away.
 */

import { describe, expect, it } from 'vitest'
import type { SimInput } from '../game/sim.ts'
import { ECHO_USES } from '../toolkit/level-spec.ts'
import { LEVEL_META, LEVEL_ROWS } from './level4-1.level.ts'
import { LEVEL_4_1_FAST_ROUTE, LEVEL_4_1_PROFILE, LEVEL_4_1_ROUTE } from './level4-1.route.ts'
import { runScriptedRoute, type RouteWaypoint } from './scripted-route.ts'

/** Every Echo use that is not world 4's own force use. */
const EARLIER_ECHO_USES = ECHO_USES.filter((use) => use !== 'forces')
const FORCES = ['wind', 'water', 'conveyor', 'saw-blade', 'updraft', 'fan'] as const

describe('world 4 level headers', () => {
  it('4-1 names the earlier Echo use it builds on, and its two forces', () => {
    expect(LEVEL_META.combines).toEqual(['platform'])
    for (const use of LEVEL_META.combines) expect(EARLIER_ECHO_USES).toContain(use)
    expect(LEVEL_META.forces).toEqual(['updraft', 'fan'])
    for (const force of LEVEL_META.forces) expect(FORCES).toContain(force)
  })
})

describe('4-1 needs each of them', () => {
  const clears = (route: readonly RouteWaypoint[], rows: readonly string[] = LEVEL_ROWS): boolean =>
    runScriptedRoute(route, { rows, rules: LEVEL_4_1_PROFILE.rules, record: [] as SimInput[] }).won

  it.each([['careful', LEVEL_4_1_ROUTE], ['fast', LEVEL_4_1_FAST_ROUTE]] as const)('the %s route', (_, route) => {
    expect(clears(route)).toBe(true)
    // No updraft, no fan, and no Echo to stand on.
    expect(clears(route, LEVEL_ROWS.map((row) => row.replaceAll('^', '.')))).toBe(false)
    expect(clears(route, LEVEL_ROWS.map((row) => row.replaceAll('E', '.')))).toBe(false)
    expect(clears(route.map((move) => ({ ...move, echo: false })))).toBe(false)
  })
})
