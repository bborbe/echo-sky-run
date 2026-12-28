import { describe, expect, it } from 'vitest'
import { buoyNote, HarbourWatch } from '../game/harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SPRINT_MAX, SUPER_H, TILE, WALK_MAX } from '../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, RELIC_COIN, SPIKE_BEETLE, tileAt } from '../physics/tilemap.ts'
import { harbourGrid, isHarbour, isHarbourDecorIndex } from '../render/art/harbour.ts'
import { Camera, logicalViewWidth } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { artKitFor, type HarbourKit } from './art-kit.ts'
import {
  BOLLARD_COL,
  BUOY_COLS,
  DOCK_ROW,
  DRY_DOCK,
  FIRST_WATER,
  FLAG,
  FLAG_COLS,
  GROUND_ROW,
  HIGH_ROW,
  LEVEL_META,
  LEVEL_ROWS,
  MOMENT,
  ROLL,
  SHIP_COL,
  YARD,
  type Crossing,
} from './level2-1.level.ts'
import { LEVEL_2_1_COIN_ROUTE, LEVEL_2_1_FAST_ROUTE, LEVEL_2_1_MISS_ROUTE, LEVEL_2_1_PROFILE, LEVEL_2_1_ROUTE, LEVEL_2_1_SMALL_ROUTE, LEVEL_2_1_YARD_ROUTE } from './level2-1.route.ts'
import { migrate, recordBestRun, recordLevelBest, SAVE_VERSION } from '../save/save.ts'
import { bestRunTrace } from './best-run-ghost.ts'
import { challengeRefusalText, verifyChallenge } from './challenge.ts'
import { LEVEL_2_1_REPLAY } from './level2-1.replay.ts'
import { enemyFreeRows } from './record.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS as ROOM_ROWS } from './test/test-2-1.level.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_2_1_PROFILE.rules
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const DECLARED = artKitFor('2-1')
if (!isHarbour(DECLARED)) throw new Error('2-1 does not declare the harbour kit')
const KIT: HarbourKit = DECLARED

/** The operator's rule: from leaving the Echo to the last landing. */
const RIDE_LIMIT_F = 180
/** How long a jump off an Echo is held: to its top. */
const HOP_F = 30
const CROSSINGS: readonly (readonly [string, Crossing])[] = [['the dry dock', DRY_DOCK], ['the first water', FIRST_WATER], ['the moment', MOMENT]]

const col = (sim: SimState): number => (sim.player.x + PLAYER_W / 2) / TILE
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
const ashore = (sim: SimState): boolean => sim.player.grounded && !sim.player.onPlatform

/** Pip standing at `atCol` on `row`, small unless said otherwise. */
function stand(atCol: number, row: number, tier: 'small' | 'super' = 'small', meter = 0): SimState {
  const sim = createSim(MAP, undefined, RULES)
  if (tier === 'super') {
    sim.power = 'super'
    sim.player.h = SUPER_H
  }
  sim.player.x = atCol * TILE
  sim.player.y = row * TILE - sim.player.h
  sim.player.meter = meter
  return sim
}

interface Ride {
  /** The bank he left, in tiles, and where he came down on solid ground. */
  readonly from: number
  readonly to: number
  readonly row: number
  readonly echoToLanding: number
  readonly power: SimState['power']
  readonly speed: number
}

/** Play a route on the populated level and take down every ride: from an Echo left in the air to solid ground. */
function play(route: readonly RouteWaypoint[]): { sim: SimState; rides: Ride[] } {
  const sim = createSim(MAP, undefined, RULES)
  const driver = createRouteDriver(route)
  const rides: Ride[] = []
  let bank = 0
  let open: { from: number; frame: number; power: SimState['power']; speed: number } | null = null
  for (let frame = 0; frame < 4000 && !sim.goalReached && sim.deaths === 0; frame++) {
    const input = driver.input(sim)
    stepSim(sim, input)
    if (input.echoPressed) open = { from: bank, frame, power: sim.power, speed: sim.field.echoes.at(-1)?.vx ?? 0 }
    if (!ashore(sim)) continue
    bank = col(sim)
    if (open !== null) rides.push({ from: open.from, to: bank, row: feet(sim), echoToLanding: frame - open.frame, power: open.power, speed: open.speed })
    open = null
  }
  return { sim, rides }
}

/** The ride over one crossing: from its bank, down on or past its far one. */
const over = (rides: readonly Ride[], c: Crossing): Ride | undefined =>
  rides.find((r) => r.from <= c.edgeCol + 1.5 && r.from > c.edgeCol - 8 && r.to >= c.landCol && r.row <= c.landRow)

describe('the layout of 2-1', () => {
  it('is the plain room the goal manager played, tile for tile, with the rolling switch between the stack and the yard', () => {
    expect(LEVEL_ROWS.map((row) => row.slice(0, ROLL.fromCol) + row.slice(ROLL.toCol + 1))).toEqual(ROOM_ROWS)
  })

  it('has three crossings as wide as it says, each at least the 13 tiles that need an Echo', () => {
    for (const [name, c] of CROSSINGS) {
      const row = c.landRow === DOCK_ROW ? DOCK_ROW : HIGH_ROW
      expect(isSolid(tileAt(MAP, c.edgeCol, DOCK_ROW)), name).toBe(true)
      const top = tileAt(MAP, c.landCol, row)
      expect(isSolid(top) || isOneWay(top), name).toBe(true)
      for (let x = c.edgeCol + 1; x < c.landCol; x++) expect(isSolid(tileAt(MAP, x, DOCK_ROW)), `${name} at ${x}`).toBe(false)
      expect(c.landCol - c.edgeCol - 1).toBe(c.gap)
      expect(c.gap).toBeGreaterThanOrEqual(13)
    }
  })

  it('lays ground under the dry dock and the moment, and none under the first water', () => {
    const ground = (c: Crossing): boolean[] => Array.from({ length: c.gap }, (_, i) => isSolid(tileAt(MAP, c.edgeCol + 1 + i, GROUND_ROW)))
    expect(ground(DRY_DOCK).every(Boolean)).toBe(true)
    expect(ground(MOMENT).every(Boolean)).toBe(true)
    expect(ground(FIRST_WATER).some(Boolean)).toBe(false)
  })

  it('puts a flag right before each hard spot: the first water, the beetle yard, the moment', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual(FLAG_COLS)
    expect(FIRST_WATER.edgeCol - FLAG.water).toBeLessThan(16)
    expect(YARD.planks.fromCol - FLAG.yard).toBe(1)
    expect(MOMENT.edgeCol - FLAG.moment).toBeLessThan(18)
  })

  it('plays under the rules the operator accepted, and under no others', () => {
    expect(LEVEL_META.echoMomentum && LEVEL_META.echoByRunKey).toBe(true)
    // The whole ghost presses its one switch: decided with the room behind the stack.
    expect(simRulesFor('2-1')).toEqual({ momentumEcho: true, echoByRunKey: true, wholeGhostPresses: true })
  })
})

describe('what a player had from the shorter 2-1', () => {
  // The recorded clear of the layout before the rolling switch: what a save and shared links still hold.
  const OLD_RUN = '1x0,263x1,1x7,23x3,1xh,104x0,1x7,29x3,43x1,1x7,13x3,23xy,24x2,26x1,1x7,52x3,101x1,1x7,23x3,1xh,79x0,1x7,29x3,58x1,1x7,40x3,1x7,36x3,162x1,1x7,23x3,1xh,177x0,1x7,11x3,8x1,42xw,20x1,1xw,1x0,101x9,1xf,27xb,1xp,103x0,1xf,29xb,40x9,5x1'
  const OLD_FRAMES = 1733
  /** The map the recorder plays on. */
  const BARE = parseLevel(enemyFreeRows(LEVEL_ROWS))

  it('never runs as a ghost through the longer level, and stays in the save', () => {
    const save = migrate({ version: SAVE_VERSION, bestSeconds: null, bestTimes: { '2-1': OLD_FRAMES / 60 }, bestRuns: { '2-1': OLD_RUN } })
    expect(bestRunTrace(save, '2-1', BARE, RULES)).toBeNull()
    const now = recordLevelBest(recordBestRun(save, '2-1', LEVEL_2_1_REPLAY.frames / 60, LEVEL_2_1_REPLAY.inputs), '2-1', LEVEL_2_1_REPLAY.frames / 60)
    expect(bestRunTrace(now, '2-1', BARE, RULES)).not.toBeNull()
    expect(now.bestRuns?.['2-1']).toBe(OLD_RUN)
    expect(now.bestTimes?.['2-1']).toBe(OLD_FRAMES / 60)
  })

  it('is refused as a challenge link, and a run of today is taken', () => {
    const old = verifyChallenge({ level: '2-1', frames: OLD_FRAMES, inputs: OLD_RUN }, BARE, '2-1')
    expect(old.ok ? 'taken' : challengeRefusalText(old.reason)).toBe('THIS CHALLENGE DOES NOT FIT THE LEVEL AS IT IS NOW')
    expect(verifyChallenge({ level: '2-1', frames: LEVEL_2_1_REPLAY.frames, inputs: LEVEL_2_1_REPLAY.inputs }, BARE, '2-1')).toEqual({ ok: true })
  })
})

describe('the way through 2-1', () => {
  it('is open to small Pip: no death, no hit, small to the last landing, every crossing within 180 frames', () => {
    const { sim, rides } = play(LEVEL_2_1_SMALL_ROUTE)
    expect([sim.goalReached, sim.deaths, sim.power]).toEqual([true, 0, 'small'])
    for (const [name, c] of CROSSINGS) {
      const ride = over(rides, c)
      expect(ride, name).toBeDefined()
      expect(ride!.power, name).toBe('small')
      expect(ride!.echoToLanding, name).toBeLessThanOrEqual(RIDE_LIMIT_F)
    }
  })

  it('keeps the 180 frames on the careful and on the fast route too', () => {
    for (const route of [LEVEL_2_1_ROUTE, LEVEL_2_1_FAST_ROUTE]) {
      const { sim, rides } = play(route)
      expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
      for (const [name, c] of CROSSINGS) expect(over(rides, c)?.echoToLanding, name).toBeLessThanOrEqual(RIDE_LIMIT_F)
    }
  })

  it('takes slow Echoes at the two teaching crossings and a sprinting one at the moment', () => {
    const { rides } = play(LEVEL_2_1_SMALL_ROUTE)
    expect(CROSSINGS.map(([, c]) => over(rides, c)?.speed)).toEqual([WALK_MAX, WALK_MAX, SPRINT_MAX])
  })

  it('lets one run take all three coins', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const { sim } = play(LEVEL_2_1_COIN_ROUTE)
    expect([sim.goalReached, sim.deaths, sim.relicCoins.collected]).toEqual([true, 0, 3])
  })

  it('forgives a missed moment: down in the shallows, back up the planks, and then aboard', () => {
    const { sim, rides } = play(LEVEL_2_1_MISS_ROUTE)
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
    const missed = rides.findIndex((r) => r.row === GROUND_ROW)
    expect(missed).toBeGreaterThan(0)
    expect(rides[missed].from).toBeGreaterThan(FLAG.moment)
    expect(rides[missed].to).toBeGreaterThan(MOMENT.edgeCol + 1)
    expect(rides[missed].speed).toBe(WALK_MAX)
    // The try after it is the same launch, and it lands.
    const second = rides[missed + 1]
    expect(second.row).toBe(HIGH_ROW)
    expect(second.to).toBeGreaterThanOrEqual(MOMENT.landCol)
    expect(second.echoToLanding).toBeLessThanOrEqual(RIDE_LIMIT_F)
  })
})

/**
 * How long he may take to jump off the Echo. He runs up over `runUp` tiles with the run key held, jumps `early`
 * tiles before the edge, leaves the Echo `echo` frames later and stands on it. Counted are the frames on which a
 * jump off it comes down on the far bank or reaches the flag; every `EVERY_F`-th frame is tried and stands for them all.
 */
const EVERY_F = 5
function jumpOff(map: typeof MAP, c: Crossing, runUp: number, early: number, echo: number, tier: 'small' | 'super'): { speed: number; frames: number; beforeEnd: number } {
  const sim = createSim(map, undefined, RULES)
  if (tier === 'super') {
    sim.power = 'super'
    sim.player.h = SUPER_H
  }
  sim.player.x = (c.edgeCol - runUp) * TILE
  sim.player.y = DOCK_ROW * TILE - sim.player.h
  let left = -1
  for (let f = 0; f < 600; f++) {
    const press = left < 0 && sim.player.x >= (c.edgeCol + 1 - early) * TILE - PLAYER_W
    if (press) left = f
    const t = left < 0 ? -1 : f - left
    stepSim(sim, { ...IDLE, right: true, sprint: true, jump: t >= 0 && t < echo, jumpPressed: press, echoPressed: t === echo })
    if (t === echo) break
  }
  const speed = sim.field.echoes.at(-1)?.vx ?? 0
  let frames = 0
  let first = -1
  let f = 0
  for (; f < 260 && sim.field.echoes.length > 0; f++) {
    if (f % EVERY_F === 0 && sim.player.onPlatform) {
      const off = cloneSim(sim)
      for (let k = 0; k < 160 && off.deaths === 0 && !off.goalReached && !(k > 3 && ashore(off)); k++) {
        stepSim(off, { ...IDLE, right: true, sprint: true, jump: k < HOP_F, jumpPressed: k === 0 })
      }
      if (off.goalReached || (off.deaths === 0 && ashore(off) && off.player.x + PLAYER_W > c.landCol * TILE && feet(off) <= c.landRow)) {
        if (first < 0) first = f
        frames += EVERY_F
      }
    }
    stepSim(sim, IDLE)
  }
  return { speed, frames, beforeEnd: first < 0 ? 0 : f - first }
}

// Operator, 2026-12, on the moment: "the ghost disappears before we reach the other side, so you have to jump in
// the last second". From a full sprint there was time; from a running start, as after a miss, there was not.
// The 75 frames below hold for the starts tested here, where the shortest is 78 frames (1.3 s) — not for every
// start: a jump 3 to 5 tiles early with an Echo left early leaves as little as 57 frames (0.95 s).
describe('the time to jump off an Echo', () => {
  /** A running start, not a sprint: from close to the edge, up to four tiles early, the Echo early or late. */
  const starts = [4, 6].flatMap((runUp) => [0, 1, 2, 4].flatMap((early) => [16, 26, 36].map((echo) => [runUp, early, echo] as const))).filter(([runUp, early]) => early < runUp - 1)
  const times = (map: typeof MAP, c: Crossing) =>
    starts.flatMap(([runUp, early, echo]) => (['small', 'super'] as const).map((tier) => ({ at: `run-up ${runUp}, ${early} early, Echo at ${echo}, ${tier}`, ...jumpOff(map, c, runUp, early, echo, tier) })))

  it('is at least 75 frames (78 measured) for the starts tested here, not every start, and begins that long before the Echo is gone', () => {
    const all = times(MAP, MOMENT)
    expect(all.some((t) => t.speed < SPRINT_MAX), 'some are no sprint').toBe(true)
    for (const t of all) {
      expect(t.frames, t.at).toBeGreaterThanOrEqual(75)
      // The first try that lands may come up to `EVERY_F - 1` frames after the first that would.
      expect(t.beforeEnd + EVERY_F - 1, t.at).toBeGreaterThanOrEqual(75)
    }
  })

  it('was as little as half a second without the gangway', () => {
    const bare = parseLevel(LEVEL_ROWS.map((row, i) => (i === HIGH_ROW ? row.slice(0, MOMENT.landCol) + '.'.repeat(SHIP_COL - MOMENT.landCol) + row.slice(SHIP_COL) : row)))
    expect(Math.min(...times(bare, { ...MOMENT, landCol: SHIP_COL }).map((t) => t.frames))).toBeLessThan(45)
  })

  // A fast, late Echo flies on over the bank there, so its shortest time ends with him over the dock, not in the water.
  it('begins at the first water nearly at once, and is at least 55 frames', () => {
    for (const t of times(MAP, FIRST_WATER)) {
      expect(t.frames, t.at).toBeGreaterThanOrEqual(55)
      expect(t.beforeEnd, t.at).toBeGreaterThanOrEqual(75)
    }
  })
})

/**
 * Up a wall from the ground below with two Echoes: leave one at `first` frames into a jump, step down for the
 * charge, back onto it, leave the second `second` frames into the jump from there, and from that onto the bank.
 */
function climb(c: Crossing, first: number, second: number): { up: boolean; deaths: number; echoes: number; left: number; frames: number } {
  const wall = c.landCol * TILE
  const sim = stand(c.landCol - 3, GROUND_ROW)
  let echoes = 0
  let frames = 0
  /** Hold a direction, and jump if `press`, until `done`; an Echo is left `echoAt` frames in. */
  const go = (dir: -1 | 0 | 1, press: boolean, done: (f: number) => boolean, echoAt = -1): void => {
    for (let f = 0; f < 200 && !(f > 0 && done(f)); f++) {
      const alive = sim.field.echoes.length
      stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, jump: press && f < 60, jumpPressed: press && f === 0, echoPressed: f === echoAt })
      if (sim.field.echoes.length > alive) echoes++
      frames++
    }
  }
  // The run-up starts once he has turned round, and he comes to rest on the first Echo before the next jump.
  const standing = (f: number): boolean => f > 2 && sim.player.grounded
  go(0, false, (f) => f > 10)
  go(0, true, standing, first)
  go(-1, false, () => ashore(sim))
  go(1, false, () => sim.player.vx > 1 && col(sim) >= c.landCol - 6.5)
  go(1, true, standing)
  go(0, false, (f) => f > 12 && sim.player.grounded)
  const left = sim.field.echoes[0]?.life ?? 0
  go(0, true, standing, second)
  go(1, true, (f) => f > 2 && sim.player.grounded)
  const up = ashore(sim) && feet(sim) === c.landRow && sim.player.x + PLAYER_W > wall
  return { up, deaths: sim.deaths, echoes, left, frames }
}

describe('no quick way round a ride', () => {
  /** Run up, jump `late` px past the edge with no Echo, and say whether he came down on the far bank. */
  function plainJump(c: Crossing, start: SimState, sprint: boolean, late: number): boolean {
    const sim = cloneSim(start)
    const edge = (c.edgeCol + 1) * TILE - PLAYER_W + late
    let left = -1
    for (let f = 0; f < 400; f++) {
      const press = left < 0 && sim.player.x >= edge
      if (press) left = f
      stepSim(sim, { ...IDLE, right: true, sprint, jump: left >= 0 && f - left < 60, jumpPressed: press })
      if (sim.deaths > 0) return false
      if (left >= 0 && f - left > 3 && ashore(sim)) return col(sim) >= c.landCol && feet(sim) <= c.landRow
    }
    return false
  }

  // Known, and the slower way: from the foot of the wall alone it takes longer than a whole ride may.
  it('two Echoes, one above the other, do climb the dry dock and the ship from below, slower than a ride', () => {
    for (const [name, c] of [CROSSINGS[0]!, CROSSINGS[2]!]) {
      const { up, deaths, echoes, frames } = climb(c, 26, 26)
      expect({ up, deaths, echoes }, name).toEqual({ up: true, deaths: 0, echoes: 2 })
      expect(frames, name).toBeGreaterThan(RIDE_LIMIT_F)
    }
  })

  it('no plain jump crosses, small or Super, at any speed, up to past the last frame of grace', () => {
    for (const [name, c] of CROSSINGS) {
      for (const tier of ['small', 'super'] as const) {
        for (const [sprint, meter] of [[false, 0], [true, 0], [true, METER_MAX]] as const) {
          const start = stand(c.edgeCol - 9, DOCK_ROW, tier, meter)
          for (let late = -30; late <= 24; late += 3) expect(plainJump(c, start, sprint, late), `${name}, ${tier}, sprint ${sprint} ${meter}, ${late} px`).toBe(false)
        }
      }
    }
  })

  it('would notice one that did: the same jump clears a gap of eight tiles', () => {
    const near: Crossing = { ...FIRST_WATER, edgeCol: 64, landCol: 72 }
    expect(plainJump({ ...near, landRow: DOCK_ROW }, stand(64, 19, 'small', METER_MAX), true, 0)).toBe(true)
  })

  it('from the ground below, a jump, an Echo and a second jump stay under the far bank', () => {
    const need = (GROUND_ROW - HIGH_ROW) * TILE
    let top = 0
    const start = stand(214, GROUND_ROW, 'small', METER_MAX)
    stepSim(start, IDLE)
    for (let echo = 20; echo <= 36; echo++) {
      for (let hop = echo + 1; hop <= echo + 16; hop++) {
        const sim = cloneSim(start)
        for (let f = 0; f < hop + 40; f++) {
          stepSim(sim, { ...IDLE, sprint: true, jump: f < echo || f >= hop, jumpPressed: f === 0 || f === hop, echoPressed: f === echo })
          top = Math.max(top, GROUND_ROW * TILE - sim.player.y - sim.player.h)
        }
      }
    }
    // Two full jumps high, so the sweep did find the best of it; and still short of the bank.
    expect(top).toBeGreaterThan(160)
    expect(top).toBeLessThan(need)
  })
})

describe('what a slow Echo costs', () => {
  it('from one bollard a slow Echo ends over the pier and a fast one on the quay', () => {
    const ends = [false, true].map((run) => {
      const sim = stand(2, DOCK_ROW)
      let jumped = -1
      for (let f = 0; f < 900; f++) {
        const press = jumped < 0 && sim.player.x >= BOLLARD_COL * TILE
        if (press) jumped = f
        const t = jumped < 0 ? -1 : f - jumped
        const before = t < 0 || t <= 20
        stepSim(sim, { ...IDLE, right: before, sprint: t === 20 ? run : before, jump: t >= 0 && t < 20, jumpPressed: press, echoPressed: t === 20 })
        if (t > 21 && ashore(sim)) break
      }
      expect(sim.deaths).toBe(0)
      return { col: col(sim), row: feet(sim) }
    })
    expect(ends[0].col).toBeLessThan(DRY_DOCK.landCol)
    expect(ends[1].col - ends[0].col).toBeGreaterThan(8)
  })

  it('never a life in the dry dock and in the moment, whenever he jumps off it', () => {
    for (const c of [DRY_DOCK, MOMENT]) {
      for (const echo of [14, 24]) {
        for (let hop = echo + 6; hop < echo + 236; hop += 23) {
          const sim = stand(c.edgeCol - 7, DOCK_ROW)
          let jumped = -1
          for (let f = 0; f < 700; f++) {
            const press = jumped < 0 && sim.player.x >= (c.edgeCol + 1) * TILE - PLAYER_W
            if (press) jumped = f
            const t = jumped < 0 ? -1 : f - jumped
            const run = t <= echo || t >= hop
            stepSim(sim, { ...IDLE, right: run, sprint: run && t !== echo, jump: (t >= 0 && t < echo) || (t >= hop && t < hop + 30), jumpPressed: press || t === hop, echoPressed: t === echo })
            if (t > hop + 3 && ashore(sim)) break
          }
          expect(sim.deaths, `edge ${c.edgeCol}, Echo at ${echo}, off at ${hop}`).toBe(0)
        }
      }
    }
  })
})

describe('the beetle yard', () => {
  /** Standing past the first flag: flags are claimed in order, so a run that begins here has to have been there. */
  const comeThisFar = (atCol: number, row: number): SimState => {
    const sim = stand(FLAG.water, DOCK_ROW)
    stepSim(sim, IDLE)
    sim.player.x = atCol * TILE
    sim.player.y = row * TILE - sim.player.h
    return sim
  }
  const beetles = (sim: SimState) => sim.enemies.enemies.filter((e) => e.kind === 'spike-beetle').sort((a, b) => a.x - b.x)

  it('keeps each beetle in its own pen', () => {
    expect(LEVEL_ROWS.join('').split(SPIKE_BEETLE)).toHaveLength(4)
    const sim = stand(FLAG.water + 3, DOCK_ROW)
    const pens = [YARD.planks, YARD.alone, YARD.pair]
    for (let f = 0; f < 1200; f++) {
      stepSim(sim, IDLE)
      beetles(sim).forEach((b, i) => {
        expect(b.x).toBeGreaterThanOrEqual(pens[i].fromCol * TILE)
        expect(b.x + b.w).toBeLessThanOrEqual((pens[i].toCol + 1) * TILE)
      })
    }
  })

  it('shows the first one under planks, where it cannot touch him', () => {
    const sim = stand(154, DOCK_ROW)
    const clear = LEVEL_ROWS.slice(0, DOCK_ROW).every((row) => row.slice(YARD.planks.fromCol, YARD.planks.toCol + 1).split('').every((ch) => ch === '.'))
    expect(clear, 'nothing over the planks').toBe(true)
    for (let f = 0; f < 900; f++) stepSim(sim, IDLE)
    expect([sim.deaths, feet(sim)]).toEqual([0, DOCK_ROW])
  })

  it('can be played on foot, with no Echo and no hit, as Super and as small Pip', () => {
    // From the stack through the flag, and the same with the flag's gift taken away again.
    for (const small of [false, true]) {
      const sim = createSim(MAP, undefined, RULES)
      const driver = createRouteDriver(LEVEL_2_1_YARD_ROUTE)
      let echoesInYard = 0
      let shrunk = false
      for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
        if (small && !shrunk && sim.power === 'super' && ashore(sim) && col(sim) > FLAG.yard + 2) {
          sim.power = 'small'
          sim.player.y += SUPER_H - SMALL_H
          sim.player.h = SMALL_H
          shrunk = true
        }
        const input = driver.input(sim)
        stepSim(sim, input)
        if (input.echoPressed && col(sim) > FLAG.yard && col(sim) < FLAG.moment) echoesInYard++
        expect(sim.invuln, `hit at ${col(sim)}`).toBe(0)
      }
      expect([sim.goalReached, sim.deaths, echoesInYard, shrunk]).toEqual([true, 0, 0, small])
    }
  })

  it('gives its flag, and Super with it, to everyone who walks out of the gate', () => {
    for (const from of [147.1, 147.6, 148.2, 148.8, 149.4]) {
      for (const sprint of [false, true]) {
        const sim = comeThisFar(from, DOCK_ROW)
        for (let f = 0; f < 300 && col(sim) < FLAG.yard + 4; f++) stepSim(sim, { ...IDLE, right: true, sprint })
        expect([sim.power, sim.respawn.x / TILE], `from ${from}, sprint ${sprint}`).toEqual(['super', FLAG.yard])
      }
    }
  })

  it('brings him back to its own flag after a death in the yard, where nothing can reach him', () => {
    const sim = comeThisFar(ROLL.wallCol + 1, DOCK_ROW)
    // Walk on, over nothing and past nobody, until the yard has cost him the life.
    for (let f = 0; f < 3000 && sim.deaths === 0; f++) stepSim(sim, { ...IDLE, right: true, jump: f % 60 < 30, jumpPressed: f % 60 === 0 })
    expect([sim.deaths, sim.lastDeath]).toEqual([1, 'hazard'])
    expect(sim.player.x).toBe(FLAG.yard * TILE)
    // The flag makes him Super again on the spot, and he may stand there as long as he likes.
    for (let f = 0; f < 1200; f++) {
      stepSim(sim, IDLE)
      expect(sim.invuln).toBe(0)
    }
    expect([sim.deaths, sim.power, sim.player.x]).toEqual([1, 'super', FLAG.yard * TILE])
  })

  it('has room to land: a beetle three tiles off when he jumps from a crate is not on him when he lands', () => {
    const bare = parseLevel(enemyFreeRows(LEVEL_ROWS))
    // Without the Gear-Goomba of the second pen, who may meet him too: only a beetle is asked about here.
    const beetlesOnly = parseLevel(LEVEL_ROWS.map((row) => row.replaceAll('g', '.')))
    /** Jump off the crate before a pen: where the beetles were as he left it, and where he came down, or null for a hit. */
    const jump = (clock: SimState, edge: number, hold: number): { beetles: number[]; landing: number | null } => {
      const sim = cloneSim(clock)
      sim.player.x = (edge - 2) * TILE
      sim.player.y = (DOCK_ROW - 1) * TILE - sim.player.h
      let left = -1
      let seen: number[] = []
      for (let f = 0; f < 200; f++) {
        const press = left < 0 && sim.player.x >= edge * TILE - PLAYER_W
        if (press) {
          left = f
          seen = beetles(sim).map((b) => (b.x + b.w / 2) / TILE)
        }
        stepSim(sim, { ...IDLE, right: true, jump: left >= 0 && f - left < hold, jumpPressed: press })
        if (sim.deaths > 0 && sim.lastDeath === 'hazard') return { beetles: seen, landing: null }
        if (left >= 0 && f - left > 2 && ashore(sim)) break
      }
      return { beetles: seen, landing: col(sim) }
    }
    for (const edge of [YARD.alone.fromCol, YARD.pair.fromCol]) {
      for (const hold of [4, 12, 40]) {
        const spot = jump(createSim(bare, undefined, RULES), edge, hold).landing!
        const clock = createSim(beetlesOnly, undefined, RULES)
        let far = 0
        let near = 0
        // Past the longest patrol, there and back.
        for (let t = 0; t < 40; t++) {
          for (let k = 0; k < 14; k++) stepSim(clock, IDLE)
          const { beetles: seen, landing } = jump(clock, edge, hold)
          if (seen.some((x) => Math.abs(x - spot) < 3)) {
            if (landing === null) near++
            continue
          }
          far++
          expect(landing, `edge ${edge}, held ${hold}, try ${t}`).not.toBeNull()
        }
        expect(far, `edge ${edge}, held ${hold}: a moment to jump`).toBeGreaterThan(5)
        expect(near, 'and jumping without looking is punished').toBeGreaterThan(0)
      }
    }
  })
})

describe('the buoys of the moment', () => {
  /** The notes heard on a route and the frames between them, taken from the last launch on. */
  function heard(route: readonly RouteWaypoint[]): { notes: number[]; frames: number[] } {
    const sim = createSim(MAP, undefined, RULES)
    const watch = new HarbourWatch(KIT, sim)
    const driver = createRouteDriver(route)
    const notes: number[] = []
    const frames: number[] = []
    for (let f = 0; f < 4000 && !sim.goalReached; f++) {
      stepSim(sim, driver.input(sim))
      watch.step(sim)
      if (watch.rang === null) continue
      notes.push(watch.rang)
      frames.push(sim.frames)
    }
    return { notes, frames }
  }

  it('ring all six on the ride, each one note higher, about 27 frames apart', () => {
    const { notes, frames } = heard(LEVEL_2_1_SMALL_ROUTE)
    expect(notes).toEqual(BUOY_COLS.map((_, i) => buoyNote(i)))
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i] - frames[i - 1]).toBeGreaterThanOrEqual(25)
      expect(frames[i] - frames[i - 1]).toBeLessThanOrEqual(29)
    }
  })

  it('start again from the lowest after a miss', () => {
    const { notes } = heard(LEVEL_2_1_MISS_ROUTE)
    expect(notes.slice(-6)).toEqual(BUOY_COLS.map((_, i) => buoyNote(i)))
    expect(notes.length).toBeGreaterThan(6)
    expect(notes[0]).toBe(0)
  })

  it('point the way from the launch, where the ship is still out of the picture', () => {
    // The real camera at the smallest view, settled on Pip as he runs up to the edge.
    const sim = stand(FLAG.moment, DOCK_ROW)
    const viewW = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
    const camera = new Camera()
    camera.setViewWidth(viewW)
    while (sim.player.x < (MOMENT.edgeCol + 1) * TILE - PLAYER_W) {
      stepSim(sim, { ...IDLE, right: true, sprint: true })
      camera.update(sim.player.x, sim.player.y, sim.player.h, MAP.cols * TILE, MAP.rows * TILE, sim.player.vx, viewSettles(sim.player, sim.field.echoes))
    }
    const right = camera.x + viewW
    expect(BUOY_COLS.filter((c) => (c + 1) * TILE < right).length).toBeGreaterThanOrEqual(2)
    expect(MOMENT.landCol * TILE).toBeGreaterThan(right)
    // He sees no ground down there: the shallows lie under the picture.
    expect(GROUND_ROW * TILE).toBeGreaterThan(camera.y + 224)
  })

  it('float over the moment alone', () => {
    for (const c of BUOY_COLS) {
      expect(c).toBeGreaterThan(MOMENT.edgeCol)
      expect(c).toBeLessThan(SHIP_COL)
    }
  })
})

describe('the look of 2-1', () => {
  const grid = harbourGrid(MAP, KIT)
  const at = (x: number, y: number): number => grid.data[y * grid.w + x]

  it('draws every solid whole, and nothing that looks solid where there is none', () => {
    const wrong: string[] = []
    for (let row = 0; row < MAP.rows; row++) {
      for (let c = 0; c < MAP.cols; c++) {
        const ch = tileAt(MAP, c, row)
        if (ch === '?') continue
        let holes = 0
        let foreign = 0
        for (let y = 0; y < TILE; y++) {
          for (let x = 0; x < TILE; x++) {
            const v = at(c * TILE + x, row * TILE + y)
            if (isSolid(ch)) {
              if (v === 0) holes++
              else if (isHarbourDecorIndex(v)) foreign++
            } else if (v !== 0 && !isHarbourDecorIndex(v) && !(isOneWay(ch) && y < 6)) foreign++
          }
        }
        if (holes > 4 || foreign > 0) wrong.push(`${c},${row}: ${holes} holes, ${foreign} foreign`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('names only solid tiles as crates, ship, shallows and basin floor', () => {
    const regions = [
      ...(KIT.cargo ?? []),
      ...(KIT.hulls ?? []),
      ...(KIT.shallows ?? []).map((s) => ({ ...s, fromRow: s.row, toRow: s.row })),
      ...(KIT.basins ?? []).map((b) => ({ ...b, fromRow: b.floorRow, toRow: b.floorRow })),
    ]
    for (const r of regions) {
      for (let row = r.fromRow; row <= r.toRow; row++) {
        for (let c = r.fromCol; c <= r.toCol; c++) expect(isSolid(tileAt(MAP, c, row)), `${c},${row}`).toBe(true)
      }
    }
  })

  it('stands its decoration on a floor in open air, and its piles under a dock', () => {
    for (const d of KIT.decor ?? []) {
      const first = Math.floor(d.col)
      const last = Math.ceil(d.col + ('tiles' in d ? (d.tiles ?? 0) : 0)) - 1
      if (d.kind === 'piles' || d.kind === 'hoist') {
        for (let c = first; c <= last; c++) expect(isSolid(tileAt(MAP, c, d.row)), `${d.kind} at ${c}`).toBe(true)
        continue
      }
      for (const c of [first, Math.max(first, last)]) {
        expect(isSolid(tileAt(MAP, c, d.floorRow)), `${d.kind} at ${c} has no floor`).toBe(true)
        expect(isSolid(tileAt(MAP, c, d.floorRow - 1)), `${d.kind} at ${c} is buried`).toBe(false)
      }
    }
  })
})

