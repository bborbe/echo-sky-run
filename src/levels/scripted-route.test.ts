/**
 * The scripted route holds the Echo key for world 3's warp.
 */

import { describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import { createRouteDriver, runScriptedRoute, runWithDriver, scriptedRouteInputs, type RouteWaypoint } from './scripted-route.ts'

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

describe('the scripted route camera', () => {
  it('passes the look margin as keepRightMargin, never as keepTop', () => {
    // The look holds the view right from col 20; without a showRow its top stays on the rest line
    // (floor row 25 → rest 256), not lifted by the 16 px look margin. Passing the margin in the
    // keepTop slot lifts the view by the margin and the bottom edge clamps it to 224.
    const COLS = 60
    const ROWS = 40
    const FLOOR_ROW = 25
    const rows = Array.from({ length: ROWS }, (_, row) => {
      if (row === FLOOR_ROW) return '#'.repeat(COLS)
      const line = '.'.repeat(COLS)
      if (row === FLOOR_ROW - 1) return `S${line.slice(1)}`
      return row === 0 ? `F${line.slice(1)}` : line
    })
    const RIGHT = { left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    let jumped = false
    const driver = {
      input(sim: { player: { x: number; grounded: boolean } }) {
        if (!jumped && sim.player.grounded && sim.player.x >= 25 * TILE) {
          jumped = true
          return { ...RIGHT, jump: true, jumpPressed: true }
        }
        return RIGHT
      },
    }
    const run = runWithDriver(driver, {
      rows,
      rules: {},
      looks: [{ fromCol: 20, showCol: 45 }],
      maxFrames: 400,
    })
    expect(run.takeoffs).toHaveLength(1)
    expect(run.takeoffs[0]!.viewTop).toBe(FLOOR_ROW * TILE - 144)
  })

  it('passes the look’s showRow as keepTop, so the scripted view lifts to the row like the game', () => {
    // The look also asks for row 10; the scripted camera must lift the view top to that row (10 * TILE)
    // while Pip stands in the look's range, as the game's camera does (`lookTop` in main.ts).
    const COLS = 60
    const ROWS = 40
    const FLOOR_ROW = 21
    const rows = Array.from({ length: ROWS }, (_, row) => {
      if (row === FLOOR_ROW) return '#'.repeat(COLS)
      const line = '.'.repeat(COLS)
      if (row === FLOOR_ROW - 1) return `S${line.slice(1)}`
      return row === 0 ? `F${line.slice(1)}` : line
    })
    const RIGHT = { left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    let jumped = false
    const driver = {
      input(sim: { player: { x: number; grounded: boolean } }) {
        if (!jumped && sim.player.grounded && sim.player.x >= 25 * TILE) {
          jumped = true
          return { ...RIGHT, jump: true, jumpPressed: true }
        }
        return RIGHT
      },
    }
    const run = runWithDriver(driver, {
      rows,
      rules: {},
      looks: [{ fromCol: 20, showCol: 45, showRow: 10 }],
      maxFrames: 400,
    })
    expect(run.takeoffs).toHaveLength(1)
    // Without keepTop the view top would sit on the rest line (FLOOR_ROW * TILE - 144 = 192); with it
    // the ease has already lifted it well towards row 10 (160) by the jump five tiles into the range.
    expect(run.takeoffs[0]!.viewTop).toBeLessThanOrEqual(FLOOR_ROW * TILE - 144 - 16)
  })
})
