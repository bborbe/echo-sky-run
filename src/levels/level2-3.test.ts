import { describe, expect, it } from 'vitest'
import { overlaps } from '../game/enemies.ts'
import { HarbourWatch } from '../game/harbour-watch.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import type { HarbourKit } from './art-kit.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import {
  BOT, BOT_DECK_ROW, CARGO, CARGO_INDEX, DOCK_ROW, FLAG, FLAG_COLS, GULL_DOCK_ROW, HATCH, HOP, LEVEL_META, LEVEL_ROWS, MOMENT,
  NET_DECK_ROW, QUAY_ROW, STACK_ROW,
} from './level2-3.level.ts'
import { LEVEL_2_3_COIN_ROUTE, LEVEL_2_3_FAST_ROUTE, LEVEL_2_3_MISS_ROUTE, LEVEL_2_3_PROFILE, LEVEL_2_3_ROUTE } from './level2-3.route.ts'
import { resolveLevel } from './resolve.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'
import { simRulesFor } from './sim-rules.ts'
import { CARGO as ROOM_CARGO, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-2-3.level.ts'
import { IDLE, RULES as ROOM_RULES, Run, feet, inHatch, mid, standingAt } from './test/test-2-3-player.ts'

// The room's own tests (`test/test-2-3.test.ts`) hold every window, leap and look of this layout. Here are the
// shipped level's routes, and the first test ties the two maps together.

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_2_3_PROFILE.rules
const KIT = LEVEL_META.artKit as HarbourKit

/** The operator's rule: what a player has to do on one Echo fits into three seconds. */
const ONE_ECHO_LIMIT_F = 180

/** When the job of each lure is done, in the order of the level. */
const JOBS: Readonly<Record<'hatch' | 'bot' | 'moment', (sim: SimState) => boolean>> = {
  // Over the gull's place, in the hatch.
  hatch: inHatch,
  // On the lift, three rows up and out of the bot's reach.
  bot: (sim) => sim.cargoRiding === CARGO_INDEX.lift && feet(sim) <= (BOT_DECK_ROW - 3) * TILE,
  // In the rigging.
  moment: (sim) => sim.player.climb && sim.player.x > (MOMENT.rigging.from - 1) * TILE,
}

interface Played {
  readonly sim: SimState
  /** Frames on which his hit window was open. */
  readonly hurtF: number
  /** Per Echo, frames from its press until its job was done; null when it never was. */
  readonly jobF: readonly (number | null)[]
}

/** Play a route on the populated level. `jobs` names what each of its Echoes is for. */
function play(route: readonly RouteWaypoint[], jobs: readonly (keyof typeof JOBS)[], each?: (sim: SimState) => void): Played {
  const sim = createSim(MAP, undefined, RULES)
  const driver = createRouteDriver(route)
  const pressed: number[] = []
  const jobF: (number | null)[] = []
  let hurtF = 0
  for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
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

describe('the layout of 2-3', () => {
  it('is the accepted room, tile for tile, with its cargo, its look, its rules and its music', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
    expect(CARGO).toEqual(ROOM_CARGO)
    expect(LEVEL_META.artKit).toEqual(ROOM_META.artKit)
    for (const part of ['aloft', 'sails', 'gullSea'] as const) expect(KIT[part], part).toBeDefined()
    expect(RULES).toEqual(ROOM_RULES)
    expect([LEVEL_META.music, LEVEL_META.hint, LEVEL_META.name]).toEqual([ROOM_META.music, ROOM_META.hint, ROOM_META.name])
  })

  it('loads as a level, 174 by 76, with one start, one goal, three coins, five flags and its cargo in the rules', () => {
    const resolved = resolveLevel('2-3')
    if (resolved.kind !== 'level') throw new Error('2-3 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([174, 76])
    expect(simRulesFor('2-3')).toEqual({ momentumEcho: true, echoByRunKey: true, gullGuards: true, cargo: CARGO })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFHcCf?rkYn'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['H', 1], ['c', 3], ['C', 4], ['f', 1], ['?', 1], ['r', 1], ['k', 1], ['Y', 1], ['n', 1],
    ])
    expect(LEVEL_META.music).toBe('world-2')
  })

  // Operator, 2026-12: "Keep it only in 2-3". 5-2's accepted room declares it too (its Hook-Gull guards the wall).
  it('is one of the two shipped levels whose gulls guard their place, 2-3 and 5-2', () => {
    expect(LEVEL_CATALOGUE.length).toBeGreaterThan(10)
    expect(LEVEL_CATALOGUE.filter((level) => level.gullGuards !== undefined).map((level) => level.id)).toEqual(['2-3', '5-2'])
    expect(LEVEL_CATALOGUE.filter((level) => simRulesFor(level.id).gullGuards === true).map((level) => level.id)).toEqual(['2-3', '5-2'])
  })

  it('puts a flag right before each hard spot: the container, the hatch, the bot, the zigzag, the moment', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual(FLAG_COLS)
    const spots = [24, HATCH.netFromCol, BOT.col, HOP.nets[0].col, MOMENT.quayEnd]
    spots.forEach((col, i) => {
      expect(col).toBeGreaterThan(FLAG_COLS[i]!)
      expect(col - FLAG_COLS[i]!, `flag ${i}`).toBeLessThan(18)
      if (i > 0) expect(FLAG_COLS[i]!).toBeGreaterThan(spots[i - 1]!)
    })
  })
})

describe('the way through 2-3', () => {
  it('is open to small Pip: no death, no hit, small to the end, each Echo’s job done within 180 frames', () => {
    const { sim, hurtF, jobF } = play(LEVEL_2_3_ROUTE, ['hatch', 'bot', 'moment'])
    expect([sim.goalReached, sim.deaths, hurtF, sim.power]).toEqual([true, 0, 0, 'small'])
    within(jobF, 3)
  })

  it('keeps the 180 frames on the fast route too', () => {
    const { sim, hurtF, jobF } = play(LEVEL_2_3_FAST_ROUTE, ['hatch', 'bot', 'moment'])
    expect([sim.goalReached, sim.deaths, hurtF, sim.power]).toEqual([true, 0, 0, 'small'])
    within(jobF, 3)
  })

  it('lets one run take all three coins, and keeps the 180 frames there', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const { sim, hurtF, jobF } = play(LEVEL_2_3_COIN_ROUTE, ['hatch', 'bot', 'moment'])
    expect([sim.goalReached, sim.deaths, hurtF, sim.relicCoins.collected]).toEqual([true, 0, 0, 3])
    within(jobF, 3)
  })

  it('forgives a missed moment: he turns back on the Echo, the gull dives without him, and the next try lands', () => {
    const quays: number[] = []
    let dives = 0
    let diving = false
    const { sim, hurtF, jobF } = play(LEVEL_2_3_MISS_ROUTE, ['hatch', 'bot', 'moment', 'moment'], (s) => {
      const gull = s.enemies.enemies.find((e) => e.homeX === MOMENT.gullCol * TILE)!
      if ((gull.dive ?? 0) > 0 && !diving) dives += 1
      diving = (gull.dive ?? 0) > 0
      if (s.player.grounded && !s.player.onPlatform && s.player.x > 129 * TILE && feet(s) === QUAY_ROW * TILE) quays.push(s.frames)
    })
    expect([sim.goalReached, sim.deaths, hurtF, sim.power]).toEqual([true, 0, 0, 'small'])
    // The third Echo is the miss: its gull dives, and he is never in the rigging.
    expect(jobF).toHaveLength(4)
    expect(jobF[2]).toBeNull()
    expect(dives).toBe(2)
    expect(jobF[3]).toBeLessThanOrEqual(ONE_ECHO_LIMIT_F)
    // He is back on the quay, waits for the gull, and is off again within eight seconds.
    const back = quays.findIndex((f, i) => i > 0 && f - quays[i - 1]! > 30)
    expect(back).toBeGreaterThan(0)
    expect(quays.at(-1)! - quays[back]!).toBeLessThan(480)
  })
})

describe('the moment', () => {
  interface Seen {
    /** The gull's last frame in the ghost, its splash, and Pip's first frame in the rigging. */
    readonly through: number
    readonly splash: number
    readonly caught: number
    /** Frames of its dive, and frames of it on which it met Pip. */
    readonly diveF: number
    readonly metPip: number
    /** He held the rigging as it met the water. */
    readonly hanging: boolean
  }
  function watch(route: readonly RouteWaypoint[]): Seen {
    let harbour: HarbourWatch | null = null
    const seen = { through: 0, splash: 0, caught: 0, diveF: 0, metPip: 0, hanging: false }
    const { sim } = play(route, ['hatch', 'bot', 'moment'], (s) => {
      harbour ??= new HarbourWatch(KIT, s)
      harbour.step(s)
      const gull = s.enemies.enemies.find((e) => e.homeX === MOMENT.gullCol * TILE)!
      if ((gull.dive ?? 0) > 0) {
        seen.diveF += 1
        if (s.field.echoes.some((e) => overlaps(gull, e))) seen.through = s.frames
        if (overlaps(gull, { x: s.player.x, y: s.player.y, w: PLAYER_W, h: s.player.h })) seen.metPip += 1
      }
      if (seen.caught === 0 && JOBS.moment(s)) seen.caught = s.frames
      if (harbour.plunged) {
        expect(seen.splash, 'one splash only').toBe(0)
        expect(harbour.plunge!.y).toBe(KIT.gullSea!.waterY)
        seen.splash = s.frames
        seen.hanging = s.player.climb
      }
    })
    expect(sim.goalReached).toBe(true)
    expect(seen.through).toBeGreaterThan(0)
    expect(seen.splash).toBeGreaterThan(seen.through)
    expect(seen.metPip).toBe(0)
    // Nothing stops the dive: it goes on under the water for its whole time.
    expect(seen.diveF).toBeGreaterThanOrEqual(98)
    return seen
  }

  it('sends the gull through the ghost and into the sea while Pip hangs in the rigging', () => {
    // The fast route: he jumps for the gull out of a run and holds the run key as he leaps.
    const seen = watch(LEVEL_2_3_FAST_ROUTE)
    expect(seen.hanging).toBe(true)
    expect(seen.caught).toBeLessThan(seen.splash)
  })

  it('at a walk he is still in the air as it goes under, and holds the rigging within half a second', () => {
    const seen = watch(LEVEL_2_3_ROUTE)
    expect(seen.hanging).toBe(false)
    expect(seen.caught - seen.splash).toBeGreaterThan(0)
    expect(seen.caught - seen.splash).toBeLessThanOrEqual(30)
  })

  // The second, the bot's, is not in this list: see the known gaps.
  it.each([[1, 'the hatch'], [3, 'the moment']])('needs its lure: the careful route without the bait of Echo %i, %s, fails', (nth) => {
    const sim = createSim(MAP, undefined, RULES)
    const driver = createRouteDriver(LEVEL_2_3_ROUTE)
    let presses = 0
    for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
      const input = driver.input(sim)
      if (input.echoPressed) presses += 1
      stepSim(sim, input.echoPressed && presses === nth ? { ...input, echoPressed: false } : input)
    }
    expect([sim.goalReached, sim.deaths]).toEqual([false, 1])
  })
})

/** The careful route up to its first frame on which `until` holds. */
function reach(until: (sim: SimState) => boolean): Run {
  const run = new Run(createSim(MAP, undefined, RULES))
  const driver = createRouteDriver(LEVEL_2_3_ROUTE)
  for (let f = 0; f < 4000 && !until(run.sim); f++) run.step(driver.input(run.sim))
  expect(until(run.sim)).toBe(true)
  return run
}
const onQuay = (sim: SimState): boolean => sim.player.grounded && feet(sim) === QUAY_ROW * TILE && sim.player.x > FLAG.moment * TILE

// NOT WANTED, and left as they are: the operator accepted the layout. They are pinned so that nobody takes them for
// proved shut; closing one turns its test red.
describe('known gaps', () => {
  it('the moment can be passed with an Echo that stands still', () => {
    const run = reach(onQuay)
    const p = run.sim.player
    run.walkTo(120 * TILE)
    run.until(() => p.x >= 2096, { right: true, sprint: true })
    let f = 0
    run.until(() => run.sim.field.echoes.length > 0, () => {
      const braking = f > 18
      const stand = braking && Math.abs(p.vx) <= 0.001 && p.vy > -1
      return { jump: f < 30, jumpPressed: f++ === 0, right: !braking, sprint: !braking, left: braking && p.vx > 0.05, echoPressed: stand }
    }, 90)
    expect(run.sim.field.echoes[0]?.vx ?? 0).toBe(0)
    run.until(() => p.grounded, {}, 40)
    let g = 0
    run.until(() => p.climb, () => ({ right: true, sprint: true, up: true, jump: g < 30, jumpPressed: g++ === 0 }), 150)
    expect(JOBS.moment(run.sim)).toBe(true)
    expect([run.sim.deaths, run.hurtF]).toEqual([0, 0])
  })

  it('the careful route gets past the bot with its second Echo left out: the jump over the bot is enough', () => {
    const sim = createSim(MAP, undefined, RULES)
    const driver = createRouteDriver(LEVEL_2_3_ROUTE)
    let presses = 0
    for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
      const input = driver.input(sim)
      if (input.echoPressed) presses += 1
      stepSim(sim, input.echoPressed && presses === 2 ? { ...input, echoPressed: false } : input)
    }
    expect([presses, sim.goalReached, sim.deaths]).toEqual([3, true, 0])
  })

  it('who comes to the lift just as it rests in the deck gets away from the bot without an Echo', () => {
    const past: boolean[] = []
    for (let wait = 0; wait < 156; wait += 12) {
      const run = reach((sim) => sim.player.grounded && feet(sim) === BOT_DECK_ROW * TILE && sim.player.x >= (FLAG.bot - 0.5) * TILE)
      run.until(() => run.sim.field.echoes.length === 0, {}, 300)
      run.wait(wait)
      const { sim } = run
      const p = sim.player
      const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')!
      const lift = sim.cargo.cargo[CARGO_INDEX.lift]
      run.until(() => bot.x - p.x < 56, { right: true })
      let f = 0
      run.until(() => sim.deaths > 0 || (p.grounded && feet(sim) === NET_DECK_ROW * TILE), () => {
        const top = lift.y === (BOT_DECK_ROW - 6) * TILE && sim.cargoRiding === CARGO_INDEX.lift
        const keys = f > 30 ? run.toward(88.1 * TILE) : { right: true }
        return { ...keys, ...(top || p.climb ? { right: true, left: false, up: true } : {}), jump: f < 30, jumpPressed: f++ === 0 }
      }, 900)
      past.push(sim.deaths === 0 && feet(sim) === NET_DECK_ROW * TILE)
    }
    expect(past).toContain(true)
    // And it is luck: at other moments the same keys lose to the bot.
    expect(past).toContain(false)
  })
})

describe('no dead ends: a missed step leads back without a restart', () => {
  it('costs a life in the sea and puts him back at the flag on the quay, to try again', () => {
    const run = reach(onQuay)
    const { sim } = run
    run.until(() => sim.deaths > 0, { right: true }, 600)
    expect([sim.deaths, sim.lastDeath, sim.respawn.x]).toEqual([1, 'pit', FLAG.moment * TILE])
    run.wait(60)
    expect([sim.player.grounded, feet(sim)]).toEqual([true, QUAY_ROW * TILE])
    // The gull is there again, and the same launch lands.
    const driver = createRouteDriver(LEVEL_2_3_ROUTE.slice(LEVEL_2_3_ROUTE.findLastIndex((move) => move.echo === true) - 1))
    for (let f = 0; f < 1500 && !sim.goalReached && sim.deaths === 1; f++) run.step(driver.input(sim))
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
  })

  it('costs a life to stay on the Echo of the moment until the gull is there, at the same flag', () => {
    const run = reach((sim) => sim.player.x > 137 * TILE && sim.player.onPlatform)
    const { sim } = run
    run.until(() => sim.deaths > 0, {}, 300)
    expect([sim.deaths, sim.respawn.x]).toEqual([1, FLAG.moment * TILE])
  })

  it('meets the gull of the hatch without a lure, and is back at the flag on the dock', () => {
    const run = reach((sim) => sim.player.grounded && feet(sim) === GULL_DOCK_ROW * TILE && sim.player.x > FLAG.hatch * TILE)
    const { sim } = run
    run.until(() => sim.player.climb, { right: true, up: true }, 400)
    run.until(() => sim.deaths > 0, { right: true, up: true }, 400)
    expect([sim.deaths, sim.respawn.x]).toEqual([1, FLAG.hatch * TILE])
  })

  it('meets the gull of the hatch after a walk under the bot’s flag, and still comes back to the flag on the dock', () => {
    const run = reach((sim) => sim.player.grounded && feet(sim) === GULL_DOCK_ROW * TILE && sim.player.x > FLAG.hatch * TILE)
    const { sim } = run
    const p = sim.player
    // Past the hatch on the gull's dock, a hop now and then, until he is beyond the column of the flag overhead.
    let f = 0
    run.until(() => p.x > (FLAG.bot + 1) * TILE, () => ({ right: true, jump: f % 60 < 20, jumpPressed: f++ % 60 === 0 }), 600)
    expect(p.x).toBeGreaterThan((FLAG.bot + 1) * TILE)
    expect(feet(sim)).toBeGreaterThan(BOT_DECK_ROW * TILE)
    expect(sim.respawn.x).toBe(FLAG.hatch * TILE)
    run.until(() => p.x < (HATCH.netToCol + 0.2) * TILE, { left: true }, 600)
    run.until(() => sim.deaths > 0, () => (p.climb ? { right: true, up: true } : { left: p.x > (HATCH.netToCol + 0.2) * TILE, up: true }), 900)
    expect([sim.deaths, sim.respawn.x]).toEqual([1, FLAG.hatch * TILE])
    // From the deck it claims as before.
    expect(reach((s) => s.respawn.x === FLAG.bot * TILE).sim.player.grounded).toBe(true)
  })

  it('has no other flag with a way under it: solid ground from the flag to the map’s last row', () => {
    for (const cell of createSim(MAP, undefined, RULES).checkpoints) {
      let open = 0
      for (let row = cell.y / TILE + 1; row < MAP.rows; row++) if (!isSolid(tileAt(MAP, cell.x / TILE, row))) open += 1
      expect(open > 0, `flag at ${cell.x / TILE}`).toBe(cell.atHeight)
    }
  })

  it('misses the container, falls to the dock and climbs the same net again', () => {
    const run = standingAt(mid(28), DOCK_ROW)
    run.walkTo(mid(24))
    run.climbTo(STACK_ROW)
    expect(run.sim.deaths).toBe(0)
  })

  it('falls between the nets onto the ledge, and from there up the first net again', () => {
    const run = standingAt(mid(112), HOP.ledgeRow)
    run.walkTo(mid(HOP.nets[0].col))
    run.climbTo(HOP.nets[0].top)
    expect(run.sim.deaths).toBe(0)
  })

  /** A seeded random player, no Echo: it holds keys for a while, Up more often than not. */
  function wander(run: Run, seed: number, out: (sim: SimState) => boolean): 'out' | 'died' | 'stuck' {
    let s = seed
    const next = (): number => (s = (s * 48271) % 2147483647)
    for (let f = 0; f < 30000;) {
      const dir = next() % 2
      const jump = next() % 3 === 0
      const keys = { ...IDLE, left: dir === 0, right: dir === 1, up: next() % 3 !== 0, jump }
      for (let n = 6 + (next() % 60), i = 0; i < n; i++, f++) {
        run.step({ ...keys, jumpPressed: jump && i === 0 })
        if (run.sim.deaths > 0) return 'died'
        if (out(run.sim)) return 'out'
      }
    }
    return 'stuck'
  }
  const upTo = (row: number) => (sim: SimState): boolean => feet(sim) <= row * TILE && (sim.player.climb || sim.player.grounded)

  it.each([
    ['the dock at the start', 5, DOCK_ROW, upTo(STACK_ROW)],
    ['the dock behind the first stack', 30, DOCK_ROW, upTo(STACK_ROW)],
    ['the dock past the hatch, under the bot’s deck', 53, GULL_DOCK_ROW, upTo(GULL_DOCK_ROW - 4)],
    ['the bot’s deck under the lift', 89, BOT_DECK_ROW, upTo(NET_DECK_ROW)],
    ['the ledge under the nets', 111, HOP.ledgeRow, upTo(HOP.ledgeRow - 4)],
  ])('gets a random player off %s', (_name, col, row, out) => {
    for (const seed of [1, 7, 99]) expect(wander(standingAt(col * TILE, row), seed, out), `seed ${seed}`).not.toBe('stuck')
  })
})
