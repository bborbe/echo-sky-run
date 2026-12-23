/**
 * World 4's combination rule: every level names the earlier Echo use it builds on (from the `EchoUse` vocabulary) and
 * the world 4 forces it places, and its way is made of them: neither of its scripted routes clears the level when one of
 * them is taken away. That is no proof that nobody can. Without the fan 4-1 has a rare shortcut at each of its two
 * fans, which its spec names (`level4-1.spec.ts`).
 */

import { describe, expect, it } from 'vitest'
import { findForceZones, type ForceKind } from '../game/forces.ts'
import type { SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_USES } from '../toolkit/level-spec.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { LEVEL_META, LEVEL_ROWS } from './level4-1.level.ts'
import { LEVEL_4_1_FAST_ROUTE, LEVEL_4_1_PROFILE, LEVEL_4_1_ROUTE } from './level4-1.route.ts'
import { runScriptedRoute, type RouteWaypoint } from './scripted-route.ts'

/** Every Echo use that is not world 4's own force use. */
const EARLIER_ECHO_USES = ECHO_USES.filter((use) => use !== 'forces')
/** The kinds of force a map really has. */
const forcesOn = (rows: readonly string[]): Set<ForceKind> => new Set(findForceZones(parseLevel(rows)).map((zone) => zone.kind))

describe('world 4 level headers', () => {
  it('4-1 names the earlier Echo use it builds on, and its two forces', () => {
    expect(LEVEL_META.combines).toEqual(['platform'])
    for (const use of LEVEL_META.combines) expect(EARLIER_ECHO_USES).toContain(use)
    expect(LEVEL_META.forces).toEqual(['updraft', 'fan'])
  })

  it('every level that names its forces has exactly these on its map', () => {
    const declared = LEVEL_CATALOGUE.filter((level) => level.forces !== undefined)
    expect(declared.map((level) => level.id)).toContain('4-1')
    for (const level of declared) expect(new Set(level.forces), level.id).toEqual(forcesOn(level.rows))
  })

  it('sees a force that is missing from the list, and one that is not on the map', () => {
    expect(forcesOn(LEVEL_ROWS.map((row) => row.replaceAll('E', '.')))).toEqual(new Set(['updraft']))
    expect(forcesOn([...LEVEL_ROWS, 'z'])).toEqual(new Set(['updraft', 'fan', 'saw-blade']))
  })
})

describe('the way through 4-1 needs each of them', () => {
  const clears = (route: readonly RouteWaypoint[], rows: readonly string[] = LEVEL_ROWS): boolean =>
    runScriptedRoute(route, { rows, rules: LEVEL_4_1_PROFILE.rules, record: [] as SimInput[] }).won

  it.each([['careful', LEVEL_4_1_ROUTE], ['fast', LEVEL_4_1_FAST_ROUTE]] as const)('the %s route does not clear it without the updraft, the fan or the Echo', (_, route) => {
    expect(clears(route)).toBe(true)
    // No updraft, no fan, and no Echo to stand on.
    expect(clears(route, LEVEL_ROWS.map((row) => row.replaceAll('^', '.')))).toBe(false)
    expect(clears(route, LEVEL_ROWS.map((row) => row.replaceAll('E', '.')))).toBe(false)
    expect(clears(route.map((move) => ({ ...move, echo: false })))).toBe(false)
  })
})
