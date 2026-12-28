/**
 * World 4's combination rule: every level names the earlier Echo use it builds on (from the `EchoUse` vocabulary) and
 * the world 4 forces it places, and its way is made of them: neither of its scripted routes clears the level when one of
 * them is taken away. That is no proof that nobody can. Without the fan 4-1 has a rare shortcut at each of its two
 * fans, which its spec names (`level4-1.spec.ts`).
 */

import { describe, expect, it } from 'vitest'
import { findForceZones, type ForceKind } from '../game/forces.ts'
import { findSaws } from '../game/saw-blade.ts'
import type { SimInput } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_USES } from '../toolkit/level-spec.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { LEVEL_META, LEVEL_ROWS } from './level4-1.level.ts'
import { LEVEL_4_1_FAST_ROUTE, LEVEL_4_1_PROFILE, LEVEL_4_1_ROUTE } from './level4-1.route.ts'
import { LEVEL_META as META_4_2, LEVEL_ROWS as ROWS_4_2 } from './level4-2.level.ts'
import { LEVEL_4_2_FAST_ROUTE, LEVEL_4_2_PROFILE, LEVEL_4_2_ROUTE } from './level4-2.route.ts'
import { LEVEL_META as META_4_3, LEVEL_ROWS as ROWS_4_3 } from './level4-3.level.ts'
import { LEVEL_4_3_FAST_ROUTE, LEVEL_4_3_PROFILE, LEVEL_4_3_ROUTE } from './level4-3.route.ts'
import { LEVEL_META as META_4_4, LEVEL_ROWS as ROWS_4_4 } from './level4-4.level.ts'
import { LEVEL_4_4_PROFILE, createLevel44FastRouteDriver, createLevel44RouteDriver } from './level4-4.route.ts'
import { runScriptedRoute, runWithDriver, type RouteWaypoint } from './scripted-route.ts'
import { TEST_ROOMS } from './test-rooms.ts'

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

  it('4-2 names the platform and the switch-holder, and its forces', () => {
    expect(META_4_2.combines).toEqual(['platform', 'switch-holder'])
    for (const use of META_4_2.combines) expect(EARLIER_ECHO_USES).toContain(use)
    expect(META_4_2.forces).toEqual(['water', 'flowing-water', 'spark-eel', 'updraft', 'fan', 'wind'])
  })

  it('4-3 names the platform, and its forces', () => {
    expect(META_4_3.combines).toEqual(['platform'])
    for (const use of META_4_3.combines) expect(EARLIER_ECHO_USES).toContain(use)
    expect(META_4_3.forces).toEqual(['conveyor', 'updraft', 'saw-blade'])
  })

  it('4-4 names the platform and the switch-holder, and its seven forces', () => {
    expect(META_4_4.combines).toEqual(['platform', 'switch-holder'])
    for (const use of META_4_4.combines) expect(EARLIER_ECHO_USES).toContain(use)
    expect(META_4_4.forces).toEqual(['updraft', 'fan', 'water', 'flowing-water', 'conveyor', 'saw-blade', 'spark-eel'])
  })

  it('every level that names its forces has exactly these on its map', () => {
    const declared = LEVEL_CATALOGUE.filter((level) => level.forces !== undefined)
    expect(declared.map((level) => level.id)).toEqual(expect.arrayContaining(['4-1', '4-2', '4-3', '4-4']))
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
    const without = { rows: LEVEL_ROWS, rules: LEVEL_4_1_PROFILE.rules, record: [] as SimInput[] }
    expect(runScriptedRoute(route.map((move) => ({ ...move, echo: false, echoHold: undefined })), without).won).toBe(false)
    expect(without.record.some((input) => input.echoPressed)).toBe(false)
  })
})

describe('the way through 4-2 needs what carries the Echo', () => {
  const clears = (route: readonly RouteWaypoint[], rows: readonly string[] = ROWS_4_2): boolean =>
    runScriptedRoute(route, { rows, rules: LEVEL_4_2_PROFILE.rules, record: [] as SimInput[] }).won
  const swap = (from: string, to: string): readonly string[] => ROWS_4_2.map((row) => row.replaceAll(from, to))

  it.each([['careful', LEVEL_4_2_ROUTE], ['fast', LEVEL_4_2_FAST_ROUTE]] as const)('the %s route does not clear it without the current, the still water, the updraft or the Echo', (_, route) => {
    expect(clears(route)).toBe(true)
    // A stream that stands still, wells without water, no updraft, no switch to hold, and no Echo to leave.
    for (const rows of [swap('}', '~'), swap('~', '.'), swap('^', '.'), swap('s', '.')]) expect(clears(route, rows)).toBe(false)
    expect(clears(route.map((move) => ({ ...move, echoHold: false })))).toBe(false)
    expect(clears(route.map((move) => ({ ...move, echo: false })))).toBe(false)
  })

  it('needs the fan over the pit at a run; with a full sprint two jumps and an Echo reach the ledge without it', () => {
    expect(clears(LEVEL_4_2_ROUTE, swap('E', '.'))).toBe(false)
    expect(clears(LEVEL_4_2_FAST_ROUTE, swap('E', '.'))).toBe(true)
  })

  it('the eel and the draught are in his way, not his means: without them the same route clears it too', () => {
    expect(clears(LEVEL_4_2_ROUTE, swap('Z', '}'))).toBe(true)
    expect(clears(LEVEL_4_2_ROUTE, swap('B', '.'))).toBe(true)
  })
})

describe('the way through 4-3 needs the belts, the draft and the Echo', () => {
  const clears = (route: readonly RouteWaypoint[], rows: readonly string[] = ROWS_4_3): boolean =>
    runScriptedRoute(route, { rows, rules: LEVEL_4_3_PROFILE.rules, record: [] as SimInput[] }).won
  const swap = (from: string, to: string): readonly string[] => ROWS_4_3.map((row) => row.replaceAll(from, to))

  it.each([['careful', LEVEL_4_3_ROUTE], ['fast', LEVEL_4_3_FAST_ROUTE]] as const)('the %s route does not clear it with belts that stand still, without the draft, without the lift, or without the Echo', (_, route) => {
    expect(clears(route)).toBe(true)
    for (const rows of [swap('>', '#'), swap('^', '.'), swap('p', '.')]) expect(clears(route, rows)).toBe(false)
    expect(clears(route.map((move) => ({ ...move, echo: false })))).toBe(false)
  })

  it('the saws and the belts that run back are in his way, not his means: without them the same route clears it too', () => {
    expect(clears(LEVEL_4_3_ROUTE, swap('z', '.'))).toBe(true)
    expect(clears(LEVEL_4_3_ROUTE, swap('<', '#'))).toBe(true)
  })
})

describe('the way through 4-4 needs the forces and the Echo', () => {
  const clears = (rows: readonly string[], driver = createLevel44RouteDriver()): boolean =>
    runWithDriver(driver, { rows, rules: LEVEL_4_4_PROFILE.rules, maxFrames: 6000 }).won
  const swap = (from: string, to: string): readonly string[] => ROWS_4_4.map((row) => row.replaceAll(from, to))

  it.each([['careful', createLevel44RouteDriver], ['fast', createLevel44FastRouteDriver]] as const)('the %s route does not clear it without the updraft, the fan, the belt, the current, the switch or the Echo', (_, driver) => {
    expect(clears(ROWS_4_4, driver())).toBe(true)
    // No updraft: the shaft's Echo never rises. No fan: the Echo is not blown over the gap. No belt: it stops short of the ledge.
    // Still water in place of the current: the Echo never reaches the switch. No switch: the gate never opens.
    for (const rows of [swap('^', '.'), swap('E', '.'), swap('>', '#'), swap('}', '~'), swap('s', '.')]) expect(clears(rows, driver()), rows.join('\n').length.toString()).toBe(false)
  })

  it('the saws, the eels and the coins are in his way or beside it, not his means: without them the same route clears it too', () => {
    expect(clears(swap('z', '.'))).toBe(true)
    expect(clears(swap('Z', '.'))).toBe(true)
    expect(clears(swap('c', '.'))).toBe(true)
    // The timed door is in his way too; the careful route waits for it by name, so it is left in place here.
  })
})

describe('the saws of every level and room', () => {
  it('are fair pieces: a full box out of a floor, a wall or a ceiling, compact, and no longer than three tiles', () => {
    const wrong = [...LEVEL_CATALOGUE, ...TEST_ROOMS].flatMap(({ id, rows }) =>
      findSaws(parseLevel(rows)).filter((saw) => saw.fault !== null).map((saw) => `${id} at ${saw.x / TILE},${saw.y / TILE}: ${saw.fault}`))
    expect(wrong).toEqual([])
  })
})
