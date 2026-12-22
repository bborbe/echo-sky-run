/**
 * The scripted route's Echo-key hold: a route waypoint can press and hold the Echo key for
 * `WARP_HOLD_F` frames, which is what world 3's warp needs. The driver counts the hold with the
 * shared `EchoHold` and writes `echoHeldF`; a level without the warp keeps the inputs it always had.
 */

import { describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createRouteDriver, runScriptedRoute, scriptedRouteInputs, type RouteWaypoint } from './scripted-route.ts'

/** A wall to jump at (so the Echo is placed mid-air), a floor, a spawn and a goal. */
const WARP_ROWS: readonly string[] = [
  '########################',
  '#......................#',
  '#......................#',
  '#......................#',
  '#.....#................#',
  '#S....#.............F..#',
  '########################',
]

const WARP_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 64, jump: true, echo: true, end: 'grounded' },
  { dir: 'none', echoHold: true, end: 'held' },
  { dir: 'right', x: 20 * 16, end: 'goal' },
]

describe('the scripted route holds the Echo key', () => {
  it('warps back to the Echo it left mid-air, and the recorded inputs replay to the goal', () => {
    const rules = { warp: true }
    const recorded: SimInput[] = []
    const run = runScriptedRoute(WARP_ROUTE, { rows: WARP_ROWS, rules, record: recorded })

    expect(run.won).toBe(true)
    expect(run.echoesPlaced).toBe(1)
    // A real hold: the press frame starts at 1 and the count climbs to the warp threshold.
    const held = recorded.map((input) => input.echoHeldF ?? 0)
    expect(held.filter((h) => h > 0)).toEqual(Array.from({ length: WARP_HOLD_F }, (_, i) => i + 1))
    const pressFrame = recorded.findIndex((input) => (input.echoHeldF ?? 0) === 1 && input.echoPressed)
    expect(pressFrame).toBeGreaterThanOrEqual(0)

    // Replay through a fresh sim: the warp consumed the Echo, so the Echo list dropped by one.
    const sim = createSim(parseLevel(WARP_ROWS), undefined, rules)
    let warps = 0
    for (const input of recorded) {
      const before = sim.field.echoes.length
      stepSim(sim, input)
      if (sim.field.echoes.length < before) warps += 1
    }
    expect(sim.goalReached).toBe(true)
    expect(warps).toBe(1)

    // Control: the same recorded inputs on the same room without the warp rule never warp, and the
    // Echo they placed is still alive at the end.
    const plain = createSim(parseLevel(WARP_ROWS), undefined, {})
    let plainWarps = 0
    for (const input of recorded) {
      const before = plain.field.echoes.length
      stepSim(plain, input)
      if (plain.field.echoes.length < before) plainWarps += 1
    }
    expect(plainWarps).toBe(0)
    expect(plain.field.echoes).toHaveLength(1)
  })

  it('cannot finish a room it cannot reach: the closed-door room leaves the route short of the goal', () => {
    const closed = ['#######', '#.....#', '#S.D.F#', '#######']
    const route: readonly RouteWaypoint[] = [{ dir: 'right', x: 5 * 16, end: 'goal' }]
    const run = runScriptedRoute(route, { rows: closed, rules: {} })
    expect(run.won).toBe(false)
  })

  it('leaves a level without the warp with the inputs it always produced', () => {
    const route: readonly RouteWaypoint[] = [
      { dir: 'right', x: 64, jump: true, echo: true, end: 'grounded' },
      { dir: 'right', x: 20 * 16, end: 'goal' },
    ]
    const inputs = scriptedRouteInputs(route, WARP_ROWS, {})
    expect(inputs.length).toBeGreaterThan(0)
    expect(inputs.every((input) => input.echoHeldF === undefined)).toBe(true)

    // And the driver starts a new run with the hold counter reset.
    const driver = createRouteDriver(WARP_ROUTE)
    const sim = createSim(parseLevel(WARP_ROWS), undefined, { warp: true })
    for (let i = 0; i < 80; i++) stepSim(sim, driver.input(sim))
    driver.reset()
    const fresh = createSim(parseLevel(WARP_ROWS), undefined, { warp: true })
    expect(driver.input(fresh).echoHeldF).toBe(0)
  })
})
