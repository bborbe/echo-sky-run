import { describe, expect, it } from 'vitest'
import { FAN_PERIOD_F } from '../../game/forces.ts'
import { NIMBUS } from '../../physics/tilemap.ts'
import { LEVEL_4_1_ROWS, NIMBUS_CELL } from '../level4-1.level.ts'
import { METER_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { FAN_GROUND, GROUND, HALL_BANK, HANG, LEFT_LEDGE, LOOP, RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP, WINDOW_SILL } from './test-4-1.level.ts'
import { Pilot } from './test-4-1-player.ts'
import { doubleDrop, hunt, stepInStillAir, type Count, type Hunt } from './test-4-1-search.ts'

// What must not be possible in level 4-1's grey room, tried by a search over key presses with a full
// sprint. A search that finds nothing is no proof, so each shaft has its control: with an Echo in the
// wind the same search comes up.

const STEPS = 200_000
const SHAFTS: readonly (readonly [string, Omit<Hunt, 'steps'>])[] = [
  ['step 3, up to the left ledge', { from: [44, GROUND], cols: [42, 55], goal: [42, LEFT_LEDGE] }],
  ['step 3, up to the right ledge', { from: [45, LEFT_LEDGE], cols: [42, 55], goal: [48, RIGHT_LEDGE] }],
  ['step 7', { from: [146, SHAFT_FOOT], cols: [144, 167], goal: [160, SHAFT_TOP] }],
  ['step 7, into the window', { from: [161, SHAFT_FOOT - 1], cols: [144, 167], goal: [153, WINDOW_SILL] }],
]
const HALL = { from: [98, GROUND], cols: [86, 112], goal: [104, HALL_BANK] } as const
describe('4-1 cannot be cheated', () => {
  it.each(SHAFTS)('%s: not by jumps, nor with Echoes as steps outside the wind, but on an Echo in it', (_, shaft) => {
    expect(hunt({ ...shaft, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...shaft, outsideWind: true, steps: STEPS })).toBeNull()
    expect(hunt({ ...shaft, steps: STEPS })).not.toBeNull()
  })

  // The bank stands twelve tiles over the lip, more than two sprint jumps with an Echo in the still air as a step between them.
  it.each([['the lip', [66, HANG.lip.row]], ['the steps of the tower', [55.5, RIGHT_LEDGE + 4]]] as const)('step 3b, from %s: not without an Echo, nor with one outside the wind as a step, but on one in it', (_, from) => {
    const step = { from, cols: [55, 84], goal: [78, HANG.bank.row] } as const
    expect(hunt({ ...step, echoes: 0, steps: 2 * STEPS })).toBeNull()
    expect(hunt({ ...step, outsideWind: true, steps: 2 * STEPS })).toBeNull()
    expect(hunt({ ...step, steps: 2 * STEPS })).not.toBeNull()
  })

  // Range: small and Super, full meter, the last ten jump frames of the tower's top, the first drop 15 to 25 frames after
  // the jump and the second 21 to 35 after that, one frame each. The control is the same map with the turtle it once had.
  it('step 3b: two shell drops off the tower’s top and no Echo carry him to the bank only on the map with a turtle', () => {
    const turtle: Count = { tries: 0, lands: 0 }
    const own: Count = { tries: 0, lands: 0 }
    for (const tall of [false, true]) {
      doubleDrop(LEVEL_4_1_ROWS.map((row) => row.replace('g', 't')), tall, turtle)
      doubleDrop(LEVEL_4_1_ROWS, tall, own)
    }
    expect(turtle.lands).toBeGreaterThan(100)
    expect(own).toEqual({ tries: turtle.tries, lands: 0 })
  })

  // Range: small and Super, walking and at a full sprint, every quarter tile of the lip, C on every frame of the jump, the
  // second jump 0 to 24 frames after the landing. Not in it: a start on the tower, whose sprint jump with an Echo in the
  // still air is a fair shortcut. The control is the bank two tiles lower, as it once stood.
  it('step 3b: from the lip no Echo in the still air is a step up to the bank, whatever frame it is left on', () => {
    const low = LEVEL_4_1_ROWS.map((row, r) => (r === HANG.bank.row || r === HANG.bank.row + 1 ? `${row.slice(0, HANG.bank.fromCol)}.....${row.slice(HANG.bank.toCol + 1)}` : row))
    const lower: Count = { tries: 0, lands: 0 }
    const own: Count = { tries: 0, lands: 0 }
    for (const tall of [false, true]) {
      stepInStillAir(low, HANG.bank.row + 2, tall, lower)
      stepInStillAir(LEVEL_4_1_ROWS, HANG.bank.row, tall, own)
    }
    expect(lower.lands).toBeGreaterThan(0)
    expect(own.tries).toBeGreaterThan(1000)
    expect(own.lands).toBe(0)
  }, 300_000)

  // Two Echoes can: one to climb back onto with a fresh charge, the second left in the far wind out of a jump.
  it('step 4: not without an Echo, and not without the fan on one Echo', () => {
    expect(hunt({ ...HALL, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...HALL, echoes: 1, noFan: true, steps: 2 * STEPS })).toBeNull()
  })

  it('step 5: not without an Echo', () => {
    const start = [119, FAN_GROUND] as const
    expect(hunt({ from: start, cols: [111, 128], goal: [113, LOOP.ledge], echoes: 0, steps: 2 * STEPS })).toBeNull()
  })
})

/** A player who does nothing exactly: each choice falls somewhere in a range. */
interface Sloppy {
  /** What he does once the Echo is under him: wait for the turn, hop off at once at the top, or jump straight up from it. */
  readonly plan: 'waits' | 'hops' | 'climbs'
  readonly run: boolean
  /** He rides Nimbus, and holds the jump key to glide. */
  readonly cloud?: boolean
}

describe('step 5 with players who are not exact', () => {
  let seed = 5
  const some = (from: number, to: number): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return from + ((to - from) * seed) / 0x7fffffff
  }

  /** One try from the edge. True when it ends on the ledge. */
  function tries({ plan, run, cloud = false }: Sloppy): boolean {
    const p = new Pilot(run)
    const { sim } = p
    const { player } = sim
    player.x = 115 * TILE
    player.y = FAN_GROUND * TILE - player.h
    if (run) player.meter = METER_MAX
    sim.nimbus.mounted = cloud
    p.wait(2)
    p.walkTo(some(118, 119.2))
    // Who means to ride sets out in the still air or the first third of the blow away from him. The others do not look.
    const call = Math.floor(plan === 'waits' ? some(-35, 25) : some(0, FAN_PERIOD_F))
    p.until('the fan', () => sim.frames % FAN_PERIOD_F === (call + FAN_PERIOD_F) % FAN_PERIOD_F)
    const echoAt = Math.round(plan === 'climbs' ? some(16, 32) : some(14, 36))
    const out = plan === 'climbs' ? some(8, 30) : Infinity
    for (let t = 0; t <= echoAt; t++) p.step({ right: t < out, sprint: run, jump: t < 30, jumpPressed: t === 0, echoPressed: t === echoAt })
    const near = some(8, 34)
    const pause = plan === 'climbs' ? some(4, 12) : some(0, 20)
    const lean = some(4, 22)
    let jumped = -1
    let ready = 0
    for (let t = 0; t < 420 && sim.deaths === 0; t++) {
      if (p.onSolid) return p.feet <= LOOP.ledge * TILE
      const echo = sim.field.echoes[0]
      const up = player.onPlatform && (plan === 'climbs' || p.feet < (LOOP.ledge + 0.5) * TILE)
      if (up) ready += 1
      const back = echo !== undefined && echo.x <= (LOOP.edge + 1) * TILE + near
      const off = plan === 'waits' ? up && back : up && ready > pause
      if (jumped < 0 && off && echo !== undefined && (plan === 'climbs' || player.x <= echo.x)) jumped = t
      const left = plan === 'climbs' ? jumped >= 0 && t > jumped + lean : jumped >= 0 || off
      p.step({ left, sprint: run, jump: jumped >= 0 && (cloud || t < jumped + 40), jumpPressed: t === jumped })
    }
    return false
  }
  const percent = (sloppy: Sloppy): number => {
    let there = 0
    for (let i = 0; i < 150; i++) if (tries(sloppy)) there += 1
    return (100 * there) / 150
  }

  it('waiting for the turn works far more often than any way round it', () => {
    expect(percent({ plan: 'waits', run: false })).toBeGreaterThan(80)
    // Measured: 96 of 100 waiting; 8 and 9 hopping off at once at the top, walking and running; none climbing
    // straight up at a walk, and 35 with two quick sprint jumps, which nobody does by accident.
    expect(percent({ plan: 'hops', run: false })).toBeLessThan(15)
    expect(percent({ plan: 'hops', run: true })).toBeLessThan(15)
    expect(percent({ plan: 'climbs', run: false })).toBeLessThan(6)
    expect(percent({ plan: 'climbs', run: true })).toBeLessThan(45)
  })

  it('Nimbus would spoil it, so level 4-1 has him behind the pit: gliding, a hop off at once reaches the ledge as well', () => {
    expect(percent({ plan: 'hops', run: false, cloud: true })).toBeGreaterThan(2 * percent({ plan: 'hops', run: false }))
    expect(percent({ plan: 'climbs', run: true, cloud: true })).toBeGreaterThan(50)
  })
})

// On the level's own map: the cell he waits in is a hole in the shaft's wind, and the room has none.
describe('the last shaft of level 4-1 with Nimbus', () => {
  it('is searched on the map that has him', () => {
    expect(LEVEL_4_1_ROWS[NIMBUS_CELL.row]![NIMBUS_CELL.col]).toBe(NIMBUS)
  })

  it.each([['its top', [160, SHAFT_TOP]], ['its window', [153, WINDOW_SILL]]] as const)('is no way up to %s by jumps, nor with Echoes as steps outside the wind', (_, goal) => {
    const way = { from: [161, SHAFT_FOOT - 1], cols: [144, 167], goal, rows: LEVEL_4_1_ROWS, mounted: true, steps: STEPS } as const
    expect(hunt({ ...way, echoes: 0 })).toBeNull()
    expect(hunt({ ...way, outsideWind: true })).toBeNull()
  })
})

// The press window of step 3b over all 26 press frames (16..41) and the long wait: slow, so not in the fast file.
describe('step 3b: the press window and the long wait', () => {
  /** Up to the lip's edge, jump, leave the Echo at `echoAt` frames, and stand on it. */
  function hangToEcho(p: Pilot, echoAt: number): void {
    p.pass(HANG.lip.col + 0.3)
    for (let t = 0; t < 200; t++) {
      p.step({ right: t <= echoAt, jump: t <= echoAt, jumpPressed: t === 0, echoPressed: t === echoAt })
      if (t > 3 && p.sim.player.grounded) break
    }
    if (p.onSolid) throw new Error('hang: he missed his Echo')
  }
  function standing(col: number, tall = false): Pilot {
    const p = new Pilot(false)
    if (tall) {
      p.sim.power = 'super'
      p.sim.player.h = SUPER_H
    }
    p.sim.player.x = col * TILE
    p.sim.player.y = HANG.lip.row * TILE - p.sim.player.h
    p.wait(2)
    return p
  }
  const landed = (p: Pilot): boolean => {
    if (!(p.sim.player.grounded && !p.sim.player.onPlatform && p.feet === HANG.bank.row * TILE)) return false
    try {
      p.stepTo(HANG.bank.fromCol + 2)
    } catch {
      return false
    }
    return p.feet === HANG.bank.row * TILE
  }

  it('for every press, a hop on at least 20 frames in a row lands on the bank within the 3-second rule', () => {
    // He stands on the rising Echo after the press and hops on frame k (k frames after the press), steering to the bank.
    for (let echoAt = 16; echoAt <= 41; echoAt++) {
      const base = standing(65)
      hangToEcho(base, echoAt)
      let best = 0
      let run = 0
      for (let k = 0; k < 200; k++) {
        const p = new Pilot(false, cloneSim(base.sim))
        p.echoes.push({ col: 0, row: 0, at: base.echoes[0].at, toSolid: null })
        let alive = true
        for (let f = 0; f < k; f++) {
          p.step({ right: false })
          if (p.sim.field.echoes.length === 0) {
            alive = false
            break
          }
        }
        let good = false
        if (alive) {
          try {
            p.jump(HANG.bank.fromCol + 2, { hold: 30 })
            good = landed(p) && (p.echoes[0].toSolid ?? Infinity) <= 180
          } catch {
            good = false
          }
        }
        if (good) {
          run += 1
          best = Math.max(best, run)
        } else if (alive) run = 0
        else break
      }
      // Measured: 44 at press 16, 49 at 17, 51 at 18, 57 at 20, 76 at 28, 51 at 40, 49 at 41.
      expect(best, `press ${echoAt}`).toBeGreaterThanOrEqual(20)
    }
  }, 120_000)

  it('a player who waits until the Echo is level with the bank, and up to 20 frames longer, still lands safely, small and Super', () => {
    // The long wait of 3.0 to 3.5 seconds: slower than the 3-second rule allows, and it costs him nothing. No time limit here.
    for (const tall of [false, true]) {
      for (let echoAt = 16; echoAt <= 41; echoAt++) {
        for (let wait = 0; wait <= 20; wait++) {
          const at = `${tall ? 'Super' : 'small'}, press ${echoAt}, ${wait} frames after the bank's height`
          const p = standing(65, tall)
          hangToEcho(p, echoAt)
          p.rideTo(HANG.bank.row)
          for (let f = 0; f < wait; f++) p.step({ right: false })
          expect(p.sim.field.echoes.length, at).toBe(1)
          p.jump(HANG.bank.fromCol + 2, { hold: 30 })
          p.stepTo(HANG.bank.fromCol + 2)
          expect([p.feet, p.sim.deaths], at).toEqual([HANG.bank.row * TILE, 0])
        }
      }
    }
  }, 120_000)
})
