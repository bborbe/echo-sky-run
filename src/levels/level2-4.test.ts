import { describe, expect, it } from 'vitest'
import type { SimState } from '../game/sim.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import type { HarbourKit } from './art-kit.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import {
  CARGO, CARGO_INDEX, COIN_COLS, DOCK_ROW, FLAG, FLAG_COLS, GATE, GOODS_ROW, LEDGE_ROW, LEVEL_META, LEVEL_ROWS, MOMENT, PRACTICE,
  SHIP_SPEED, WATER, YARD,
} from './level2-4.level.ts'
import {
  LEVEL_2_4_COIN_ROUTE, LEVEL_2_4_FAST_ROUTE, LEVEL_2_4_MISS_ROUTE, LEVEL_2_4_PROFILE, LEVEL_2_4_ROUTE,
} from './level2-4.route.ts'
import { resolveLevel } from './resolve.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'
import { simRulesFor } from './sim-rules.ts'
import { CARGO as ROOM_CARGO, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-2-4.level.ts'
import {
  Run, attempt, attemptStanding, feet, mid, standingAt, type Aim, type StandingTry, type Try,
} from './test/test-2-4-player.ts'

// The room's own tests (`test/test-2-4.test.ts` and its slow test) hold every window, leap and look of
// this layout. Here are the shipped level's routes, and the first test ties the two maps together.

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_2_4_PROFILE.rules
const KIT = LEVEL_META.artKit as HarbourKit

/** The operator's rule: what a player has to do on one Echo fits into three seconds. */
const ONE_ECHO_LIMIT_F = 180

/** When the job of each Echo is done, in the order of the level. */
const JOBS: Readonly<Record<'ferry' | 'gate' | 'tender' | 'wayOut' | 'ship', (sim: SimState) => boolean>> = {
  // Landed on the far goods, past the yard.
  ferry: (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === GOODS_ROW * TILE && sim.player.x > YARD.toCol * TILE,
  // Through the gate and under the roof, past its column.
  gate: (sim) => feet(sim) === DOCK_ROW * TILE && sim.player.x > (GATE.col + 1) * TILE,
  // Aboard the tender.
  tender: (sim) => sim.cargoRiding === CARGO_INDEX.tender,
  // On the mole, beside its flag.
  wayOut: (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === DOCK_ROW * TILE && sim.player.x > MOMENT.mole.from * TILE - 12,
  // Aboard the steamer.
  ship: (sim) => sim.cargoRiding === CARGO_INDEX.ship,
}

interface Played {
  readonly sim: SimState
  /** Frames on which his hit window was open. */
  readonly hurtF: number
  /** Per Echo, frames from its press until its job was done; null when it never was. */
  readonly jobF: readonly (number | null)[]
}

/** Play a route on the populated level, up to `deaths` allowed. `jobs` names what each of its Echoes is for. */
function play(route: readonly RouteWaypoint[], jobs: readonly (keyof typeof JOBS)[], each?: (sim: SimState) => void, deaths = 0): Played {
  const sim = createSim(MAP, undefined, RULES)
  const driver = createRouteDriver(route)
  const pressed: number[] = []
  const jobF: (number | null)[] = []
  let hurtF = 0
  for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths <= deaths; f++) {
    const input = driver.input(sim)
    stepSim(sim, input)
    if (input.echoPressed) {
      pressed.push(sim.frames)
      jobF.push(null)
    }
    if (sim.invuln > 0) hurtF += 1
    const n = pressed.length - 1
    if (n >= 0 && jobF[n] === null && JOBS[jobs[n]!](sim)) jobF[n] = sim.frames - pressed[n]!
    each?.(sim)
  }
  return { sim, hurtF, jobF }
}

const within = (jobF: readonly (number | null)[], count: number): void => {
  expect(jobF).toHaveLength(count)
  for (const frames of jobF) {
    expect(frames, JSON.stringify(jobF)).not.toBeNull()
    expect(frames, JSON.stringify(jobF)).toBeLessThanOrEqual(ONE_ECHO_LIMIT_F)
  }
}

describe('the layout of 2-4', () => {
  it('is the accepted room, tile for tile, with its cargo, its look, its rules and its music', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
    expect(CARGO).toEqual(ROOM_CARGO)
    expect(LEVEL_META.artKit).toEqual(ROOM_META.artKit)
    for (const part of ['departures', 'departureBoards', 'buoys', 'beams', 'moles', 'shallows'] as const) expect(KIT[part], part).toBeDefined()
    expect([KIT.board, KIT.light]).toEqual(['ride', 'afternoon'])
    // The accepted room's rules, plus the one the shipped level adds: the whole Echo presses its gear.
    expect(RULES).toEqual({ ...simRulesFor('test-2-4'), wholeGhostPresses: true })
    expect([LEVEL_META.music, LEVEL_META.name]).toEqual([ROOM_META.music, ROOM_META.name])
    // The picture board on the pier replaces the hint stone: the room has no sign text and no hint.
    expect('hint' in LEVEL_META).toBe(false)
  })

  it('loads as a level, 316 by 39, with one start, one goal, three coins, six flags and its cargo in the rules', () => {
    const resolved = resolveLevel('2-4')
    if (resolved.kind !== 'level') throw new Error('2-4 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([316, 39])
    expect(simRulesFor('2-4')).toEqual({ momentumEcho: true, echoByRunKey: true, cargo: CARGO, wholeGhostPresses: true })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicC?pbxsD'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 6], ['?', 1], ['p', 1], ['b', 2], ['x', 1], ['s', 1], ['D', 1],
    ])
    expect(LEVEL_META.music).toBe('last-departure')
  })

  it('sits in the level selection behind 2-3 and before the boss', () => {
    const world2 = LEVEL_CATALOGUE.filter((level) => level.set === 'WORLD 2').map((level) => level.id)
    expect(world2).toEqual(['2-1', '2-2', '2-3', '2-4', '2-B', '2-S'])
    expect(LEVEL_META.role).toBe('twist')
    expect(LEVEL_CATALOGUE.filter((level) => level.id === '2-4')).toHaveLength(1)
  })

  it('puts a flag right before each hard spot: the goods, the water, the gate, the practice, the pier, the mole', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual(FLAG_COLS)
    const spots = [YARD.fromCol - 1, WATER.fromCol, GATE.ledgeEnd - 6, PRACTICE.dockEnd, MOMENT.pierEnd, MOMENT.boxCol]
    spots.forEach((col, i) => {
      expect(col).toBeGreaterThan(FLAG_COLS[i]!)
      expect(col - FLAG_COLS[i]!, `flag ${i}`).toBeLessThan(18)
      if (i > 0) expect(FLAG_COLS[i]!).toBeGreaterThan(spots[i - 1]!)
    })
    // Only the pier's flag, past the level's middle, grants Super: the careful route hops over it.
    expect(sim.superCheckpoint?.x).toBe(FLAG.pier * TILE)
  })
})

describe('the way through 2-4', () => {
  it('is open to small Pip: no death, no hit, small to the end, each Echo’s job done within 180 frames', () => {
    const { sim, hurtF, jobF } = play(LEVEL_2_4_ROUTE, ['ferry', 'gate', 'tender', 'wayOut', 'ship'])
    expect([sim.goalReached, sim.deaths, hurtF, sim.power]).toEqual([true, 0, 0, 'small'])
    within(jobF, 5)
  })

  it('keeps the 180 frames on the fast route too', () => {
    const { sim, hurtF, jobF } = play(LEVEL_2_4_FAST_ROUTE, ['ferry', 'gate', 'tender', 'wayOut', 'ship'])
    expect([sim.goalReached, sim.deaths, hurtF, sim.power]).toEqual([true, 0, 0, 'small'])
    within(jobF, 5)
  })

  it('lets one run take all three coins, and keeps the 180 frames there', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const { sim, hurtF, jobF } = play(LEVEL_2_4_COIN_ROUTE, ['ferry', 'ferry', 'gate', 'tender', 'wayOut', 'ship'])
    expect([sim.goalReached, sim.deaths, hurtF, sim.relicCoins.collected]).toEqual([true, 0, 0, 3])
    within(jobF, 6)
    // The three coins are the yard's, the roof's and the channel's, and the route takes each where it is.
    expect(sim.relicCoins.coins.filter((c) => c.collected).map((c) => c.x / TILE).sort((a, b) => a - b)).toEqual(
      [COIN_COLS.yard, COIN_COLS.roof, COIN_COLS.channel].sort((a, b) => a - b),
    )
  })

  it('forgives a missed moment: he falls into the channel, comes back at the mole and the next try lands', () => {
    let back: SimState | null = null
    const { sim, hurtF, jobF } = play(
      LEVEL_2_4_MISS_ROUTE,
      ['ferry', 'gate', 'tender', 'wayOut', 'ship'],
      (s) => {
        if (back === null && s.deaths === 1 && s.player.grounded && !s.player.onPlatform) back = cloneSim(s)
      },
      1,
    )
    expect([sim.goalReached, sim.deaths, hurtF, sim.power]).toEqual([true, 1, 0, 'small'])
    expect(jobF).toHaveLength(5)
    // The last departure was missed without an Echo: the four before it did their jobs, and the fifth, the next try, landed on the ship.
    for (const frames of jobF) {
      expect(frames).not.toBeNull()
      expect(frames).toBeLessThanOrEqual(ONE_ECHO_LIMIT_F)
    }
    // He came back on the mole beside its flag, with the container home again.
    expect(back).not.toBeNull()
    expect(back!.respawn.x).toBe(FLAG.mole * TILE)
    expect(back!.player.x).toBeGreaterThan(MOMENT.mole.from * TILE - 12)
    expect(back!.cargo.cargo[CARGO_INDEX.box].x).toBe(MOMENT.boxCol * TILE)
    expect(back!.cargo.cargo[CARGO_INDEX.ship].sailed).toBe(0)
  })
})

describe('the moment', () => {
  const onBox = (options?: Parameters<typeof standingAt>[2]): Run => {
    const run = standingAt((MOMENT.boxCol + 1) * TILE, DOCK_ROW, options)
    run.wait(220)
    return run
  }
  const BOX_EDGE = (MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols) * TILE
  const aboard = (sim: SimState, index: number): Aim => ({ deck: sim.cargo.cargo[index], there: (s) => s.cargoRiding === index })

  it('casts both ships off as he leaves, slower than a fast Echo and faster than a slow one', () => {
    for (const c of CARGO) {
      if (c.look !== 'ship') continue
      expect(c.voyage.speed).toBe(SHIP_SPEED)
      expect(c.voyage.speed).toBeGreaterThan(1.25)
      expect(c.voyage.speed).toBeLessThan(2.25)
    }
  })

  it('needs its Echo: without the Echo of the way out, or of the last departure, he falls into the channel', () => {
    for (const nth of [4, 5]) {
      const sim = createSim(MAP, undefined, RULES)
      const driver = createRouteDriver(LEVEL_2_4_ROUTE)
      let presses = 0
      for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths === 0; f++) {
        const input = driver.input(sim)
        if (input.echoPressed) presses += 1
        stepSim(sim, input.echoPressed && presses === nth ? { ...input, echoPressed: false } : input)
      }
      expect([sim.goalReached, sim.deaths, sim.lastDeath], `Echo ${nth}`).toEqual([false, 1, 'pit'])
    }
  })

  // A standing Echo he comes down on never reaches the ship. The full grid is the room's slow test; here
  // the same sweeps on a coarser grid, and the known gap beside it.
  it('is never caught off a standing Echo he comes down on, whatever its height and however long he waits', () => {
    const base = onBox({ full: true })
    const caught: StandingTry[] = []
    let tries = 0
    for (let before = -4; before <= 60; before += 8) {
      for (let brakeAt = 0; brakeAt <= 30; brakeAt += 6) {
        for (const waitF of [0, 10, 90]) {
          tries += 1
          const t = { before, brakeAt, waitF }
          if (attemptStanding(new Run(cloneSim(base.sim)), BOX_EDGE, t, (s) => s.cargoRiding === CARGO_INDEX.ship)) caught.push(t)
        }
      }
    }
    expect(tries).toBeGreaterThan(60)
    expect(caught).toEqual([])
  })

  // KNOWN GAP, pinned so that nobody takes it for proved shut: jumping off a slow Echo at once, or out of
  // a jump at a full sprint, can still reach her. Whoever rides a slow Echo and waits to come over her deck
  // never does, and without the sprint jump nor does anybody who stays on it for a second.
  it('is caught by 23 of 384 quick jumps off a slow Echo, and by none that waits to come over her deck', () => {
    const base = onBox({ full: true })
    const BEFORE = [2, 8, 20, 60]
    const ECHO_AT = [2, 8, 14, 20, 26, 32]
    const LEAVE = ['step', 0, 60, 120, 180, 205, 212, 218] as const
    const caught: Try[] = []
    let tries = 0
    for (const sprint of [false, true]) {
      for (const before of BEFORE) {
        for (const echoAt of ECHO_AT) {
          for (const leave of LEAVE) {
            tries += 1
            const run = new Run(cloneSim(base.sim))
            const t: Try = { echo: 'slow', sprint, jumpAt: BOX_EDGE - before, echoAt, leave }
            if (attempt(run, t, aboard(run.sim, CARGO_INDEX.ship)) !== null) caught.push(t)
          }
        }
      }
    }
    expect(tries).toBe(384)
    expect(caught).toHaveLength(23)
    expect(caught.filter((c) => c.leave === 'step' || (!c.sprint && c.leave >= 60))).toEqual([])
  })
})

describe('no dead ends: a missed step leads back without a restart', () => {
  it('costs a life in the channel at the first launch, and puts him back at the flag on the pier', () => {
    const sim = createSim(MAP, undefined, RULES)
    const driver = createRouteDriver(LEVEL_2_4_ROUTE)
    let presses = 0
    for (let f = 0; f < 6000 && sim.deaths === 0; f++) {
      const input = driver.input(sim)
      if (input.echoPressed) presses += 1
      stepSim(sim, input.echoPressed && presses === 4 ? { ...input, echoPressed: false } : input)
    }
    expect([sim.deaths, sim.lastDeath, sim.respawn.x]).toEqual([1, 'pit', FLAG.pier * TILE])
  })

  it('stands every plain flag on solid ground, except the practice flag over the shallows and the pier flag over the channel', () => {
    // Both stand over open air a player can be in: the shallows under the practice dock are where a missed
    // tender puts him back, and the channel under the pier is where a missed way out does. Both are plain
    // flags, claimed on their column at any height, as every plain flag is; the way back up from the
    // shallows claims the practice flag, which is the respawn point above it.
    const open: number[] = []
    for (const cell of createSim(MAP, undefined, RULES).checkpoints) {
      let under = 0
      for (let row = cell.y / TILE + 1; row < MAP.rows; row++) if (!isSolid(tileAt(MAP, cell.x / TILE, row))) under += 1
      expect(cell.atHeight).toBe(false)
      open.push(under > 0 ? 1 : 0)
    }
    expect(open).toEqual([0, 0, 0, 1, 1, 0])
  })

  it('leads out of the beetles’ yard on foot, unhurt, up its planks to the near goods', () => {
    const yard = standingAt(mid(YARD.fromCol + 2), 20)
    yard.walkTo(mid(YARD.fromCol) + 4)
    yard.hop('the planks', {})
    yard.hop('the near goods', { left: true })
    expect([yard.sim.deaths, yard.hurtF, feet(yard.sim)]).toEqual([0, 0, GOODS_ROW * TILE])
  })

  it('leads back up to the dock from the far end of the shallows', () => {
    const run = standingAt(mid(PRACTICE.pierCol - 1), 38)
    run.walkTo(mid(PRACTICE.hatch.from + 1))
    for (let step = 0; step < 4; step++) run.hop(`plank ${step}`, {})
    expect([run.sim.deaths, feet(run.sim)]).toEqual([0, DOCK_ROW * TILE])
  })
})

describe('the walls of 2-4', () => {
  it('closes both edges from top to bottom, and the ledge above the gate is solid under its top', () => {
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
    for (let col = GATE.ledgeEnd - 4; col <= GATE.ledgeEnd; col++) {
      expect(isSolid(tileAt(MAP, col, LEDGE_ROW)), `ledge ${col}`).toBe(true)
    }
  })
})
