import { SAW_CUT_F, SAW_PERIOD_F } from './forces.ts'
import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { ECHO_H, placeEcho } from '../echo/echo.ts'
import { cloneSim, stateKey } from '../toolkit/reachability.ts'
import { NO_ASSISTS } from './assists.ts'
import { heightOf } from './power.ts'
import { createPiston, pistonBox, pistonExtension, PISTON_CYCLE_F, PISTON_DRAW_PX, PISTON_STEP_PX, PISTON_W, type Prop } from './props.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// An Echo over a head holds the rod down while the clock runs on. When the Echo goes, the head used to
// appear at the clock's extension on the next frame, up to 48 px higher and past anyone above it. Every
// case here is a sweep through the real `stepSim`, over every frame of the cycle the release can fall on.

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const TIERS = ['small', 'super'] as const
type Tier = (typeof TIERS)[number]

const EMPTY = '..............'
const FLOOR = '##############'
const SPAWNS = 'S............F'
/** One rod in open air, rest head at y 160. */
const OPEN = parseLevel([...Array<string>(11).fill(EMPTY), '....p.........', SPAWNS, FLOOR])
/** The same rod with a slab's underside 48 px over its rest head. */
const SLAB = parseLevel([...Array<string>(6).fill(EMPTY), '...####.......', ...Array<string>(4).fill(EMPTY), '....p.........', SPAWNS, FLOOR])
/** The same rod with a saw blade at the height of the Echo, at its side. */
const SAW = parseLevel([...Array<string>(8).fill(EMPTY), '...z..........', EMPTY, EMPTY, '....p.........', SPAWNS, FLOOR])
/** A closed room with two floor rods under open sky ('p' at col 9, 'q' at col 14), the old 1-B arena. */
const RODS_ROWS: readonly string[] = [
  ...Array<string>(11).fill('#......................#'),
  '#SC......p....q.......F#',
  '########################',
  '########################',
]
const RODS = parseLevel(RODS_ROWS)

function rodsOf(sim: SimState): Prop[] {
  return sim.props.props.filter((p) => p.kind === 'piston')
}

function feet(sim: SimState): number {
  return sim.player.y + sim.player.h
}

function top(sim: SimState, rod: Prop): number {
  return pistonBox(rod, sim.frames).y
}

function setUp(map: TileMap, tier: Tier, frame: number, rodIndex = 0): { sim: SimState; rod: Prop } {
  const sim = createSim(map, NO_ASSISTS, { warp: true })
  sim.power = tier
  sim.player.h = heightOf(tier)
  // One step before any Echo exists, as in play: every rod then has a position to be held at.
  sim.frames = frame - 1
  stepSim(sim, STILL)
  return { sim, rod: rodsOf(sim)[rodIndex] }
}

function put(sim: SimState, x: number, feetY: number): void {
  sim.player.x = x
  sim.player.y = feetY - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = false
}

/** An Echo over the rod whose underside is `lift` px above its rest head, living `life` frames. */
function hold(sim: SimState, rod: Prop, lift: number, life: number): void {
  const h = sim.player.h
  const echoTop = rod.y - lift - ECHO_H
  sim.field.airCharges = 1
  expect(placeEcho(sim.field, { x: rod.x + (PISTON_W - PLAYER_W) / 2, y: echoTop - h, w: PLAYER_W, h }, sim.map, life)).toBe(true)
}

/** A head already above his feet is not one he can be lifted by: he is beside or under it, not over it. */
function isUnder(sim: SimState, rod: Prop): boolean {
  return top(sim, rod) < feet(sim) - 1e-6
}

interface Outcome {
  /** Steps on which a head moved further than a rod travels in a frame, or an Echo draws one down. */
  jumps: number
  /** Steps on which a head at or under his feet ended above them, with him alive. */
  passed: number
  hurt: boolean
}

/** Step `frames` times, watching every rod's head and whether one passed him. Stops at the first hit. */
function watch(sim: SimState, frames: number, first: SimInput = STILL): Outcome {
  const out: Outcome = { jumps: 0, passed: 0, hurt: false }
  const rods = rodsOf(sim)
  for (let i = 0; i < frames; i++) {
    const tops = rods.map((rod) => top(sim, rod))
    // A warp moves him first, so its frame is judged on the heads alone.
    const before = i === 0 && first !== STILL ? Number.POSITIVE_INFINITY : feet(sim)
    const { deaths, invuln } = sim
    const held = sim.field.echoes.length > 0
    stepSim(sim, i === 0 ? first : STILL)
    rods.forEach((rod, k) => {
      const down = top(sim, rod) - tops[k]
      const limit = down > 0 && held ? PISTON_DRAW_PX : PISTON_STEP_PX
      if (Math.abs(down) > limit + 1e-6) out.jumps++
    })
    if (sim.deaths > deaths || sim.invuln > invuln) {
      out.hurt = true
      break
    }
    rods.forEach((rod, k) => {
      const over = sim.player.x + PLAYER_W > rod.x && sim.player.x < rod.x + rod.w
      if (over && before <= tops[k] + 1e-6 && feet(sim) > top(sim, rod) + 1e-6) out.passed++
    })
  }
  return out
}

function tally(outcomes: readonly Outcome[]): { runs: number; jumped: number; passed: number; hurt: number } {
  return {
    runs: outcomes.length,
    jumped: outcomes.filter((o) => o.jumps > 0).length,
    passed: outcomes.filter((o) => o.passed > 0).length,
    hurt: outcomes.filter((o) => o.hurt).length,
  }
}

const LIFTS = [0, 4, 12, 20.5, 28, 36, 44]

describe('an Echo that held a rod goes', () => {
  for (const tier of TIERS) {
    // One test per drop: 0 stands on the Echo, the others fall to it. Together they are the whole sweep.
    for (const [drop, atLeast] of [[0, 400], [7, 480], [30, 700]] as const) {
      it(`${tier}: it expires under him from ${drop} px over it — the head never passes him`, () => {
        const outcomes: Outcome[] = []
        for (const lift of LIFTS) {
          for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
            const { sim, rod } = setUp(OPEN, tier, frame)
            hold(sim, rod, lift, 12)
            put(sim, rod.x + 10, rod.y - lift - ECHO_H - drop)
            if (isUnder(sim, rod)) continue
            outcomes.push(watch(sim, 2 * PISTON_CYCLE_F))
          }
        }
        expect(outcomes.length).toBeGreaterThan(atLeast)
        expect(tally(outcomes)).toEqual({ runs: outcomes.length, jumped: 0, passed: 0, hurt: 0 })
      })
    }

    it(`${tier}: a warp uses it up and leaves him in its place`, () => {
      const outcomes: Outcome[] = []
      for (const lift of LIFTS) {
        for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
          const { sim, rod } = setUp(OPEN, tier, frame)
          hold(sim, rod, lift, 60)
          put(sim, 11 * TILE, 13 * TILE)
          for (let i = 0; i < 20; i++) stepSim(sim, STILL)
          // Where the warp puts his feet: the Echo's top.
          if (sim.field.echoes.length !== 1 || top(sim, rod) < sim.field.echoes[0].y) continue
          const outcome = watch(sim, 2 * PISTON_CYCLE_F, { ...STILL, echoHeldF: 12 })
          if (!sim.warpRefused) outcomes.push(outcome)
        }
      }
      expect(outcomes.length).toBeGreaterThan(400)
      expect(tally(outcomes)).toEqual({ runs: outcomes.length, jumped: 0, passed: 0, hurt: 0 })
    })

    it(`${tier}: it expires over either of the room's two floor rods`, () => {
      const outcomes: Outcome[] = []
      for (const index of [0, 1]) {
        for (const lift of LIFTS) {
          for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
            const { sim, rod } = setUp(RODS, tier, frame, index)
            hold(sim, rod, lift, 12)
            put(sim, rod.x + 10, rod.y - lift - ECHO_H - 7)
            if (isUnder(sim, rod)) continue
            outcomes.push(watch(sim, 2 * PISTON_CYCLE_F))
          }
        }
      }
      expect(outcomes.length).toBeGreaterThan(1000)
      expect(tally(outcomes)).toEqual({ runs: outcomes.length, jumped: 0, passed: 0, hurt: 0 })
    })

    it(`${tier}: under a ceiling the freed head squeezes him by the ordinary rule, never past him or into it`, () => {
      const outcomes: Outcome[] = []
      const h = heightOf(tier)
      for (let lift = 0; lift + ECHO_H + h <= 48; lift += 2.25) {
        for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
          const { sim, rod } = setUp(SLAB, tier, frame)
          hold(sim, rod, lift, 12)
          put(sim, rod.x + 10, rod.y - lift - ECHO_H)
          for (let i = 0; i < 12; i++) stepSim(sim, STILL)
          if (sim.deaths > 0 || sim.invuln > 0) continue
          outcomes.push(watch(sim, PISTON_CYCLE_F))
          if (sim.deaths === 0) {
            const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
            expect(overlapsSolid(box, SLAB), `lift ${lift} from ${frame}`).toBe(false)
          }
        }
      }
      const seen = tally(outcomes)
      expect(seen.hurt).toBeGreaterThan(0)
      expect(seen).toEqual({ runs: outcomes.length, jumped: 0, passed: 0, hurt: seen.hurt })
    })
  }

  it('a saw blade destroys it', () => {
    const outcomes: Outcome[] = []
    let cut = 0
    for (let frame = 0; frame < 3 * PISTON_CYCLE_F; frame++) {
      const { sim, rod } = setUp(SAW, 'small', frame)
      hold(sim, rod, 20, 240)
      // The blade stands at the Echo's left end, clear of Pip.
      sim.field.echoes[0].x = rod.x - 8
      put(sim, rod.x + 10, rod.y - 20 - ECHO_H)
      // Longer than the blade is harmless, so that every start sees a cut.
      outcomes.push(watch(sim, SAW_PERIOD_F - SAW_CUT_F + 1))
      if (sim.field.echoes.length === 0) cut++
    }
    expect(cut).toBe(outcomes.length)
    expect(tally(outcomes)).toEqual({ runs: outcomes.length, jumped: 0, passed: 0, hurt: 0 })
  })
})

describe('the rod around a hold', () => {
  it('climbs from where it was held at the stroke\'s own speed, and is back on its clock within the stroke', () => {
    for (const lift of LIFTS) {
      for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
        const { sim, rod } = setUp(OPEN, 'small', frame)
        const clock = createPiston(rod.x, rod.y, rod.phase)
        hold(sim, rod, lift, 12)
        for (let i = 0; i < 12; i++) stepSim(sim, STILL)
        // From the release to the end of the stroke it falls in: the head follows, then meets the clock.
        while (sim.frames % PISTON_CYCLE_F !== 0) {
          const held = pistonExtension(rod, sim.frames)
          stepSim(sim, STILL)
          const raw = pistonExtension(clock, sim.frames)
          expect(pistonExtension(rod, sim.frames), `lift ${lift} from ${frame}`).toBeCloseTo(Math.min(raw, held + PISTON_STEP_PX), 6)
        }
        for (let i = 0; i < PISTON_CYCLE_F; i++) {
          stepSim(sim, STILL)
          expect(pistonExtension(rod, sim.frames)).toBeCloseTo(pistonExtension(clock, sim.frames), 6)
        }
      }
    }
  })

  for (const tier of TIERS) {
    it(`${tier}: sinks to an Echo placed below a head that is already out, without a jump, and is held there`, () => {
      // One `expect` at the end: three on each of these steps cost more time than the steps do.
      const faults: string[] = []
      let drawn = 0
      for (const lift of LIFTS) {
        for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
          const { sim, rod } = setUp(OPEN, tier, frame)
          // He rides the head: he goes down with it, and the Echo's top takes him off it on the way.
          put(sim, rod.x + 10, top(sim, rod))
          const echoTop = rod.y - lift - ECHO_H
          hold(sim, rod, lift, 240)
          const over = feet(sim) <= echoTop + 1e-6
          const from = pistonExtension(rod, sim.frames)
          for (let i = 1; i <= 200; i++) {
            const { jumps, passed, hurt } = watch(sim, 1)
            const extension = pistonExtension(rod, sim.frames)
            const calm = jumps === 0 && passed === 0 && !hurt
            const sunk = extension <= Math.max(lift, from - i * PISTON_DRAW_PX) + 1e-6
            const above = !over || feet(sim) <= echoTop + 1e-6
            if (!(calm && sunk && above)) {
              faults.push(`lift ${lift} from ${frame}, step ${i}: jumps ${jumps}, passed ${passed}, hurt ${hurt}, extension ${extension}, feet ${feet(sim)}`)
            }
          }
          if (over && from > lift + 1) drawn++
        }
      }
      expect(faults.slice(0, 5)).toEqual([])
      expect(drawn).toBeGreaterThan(250)
    })
  }

  for (const tier of TIERS) {
    it(`${tier}: leaves alone a Pip who stands on the Echo while the head sinks past him`, () => {
      for (const lift of LIFTS) {
        for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
          const { sim, rod } = setUp(OPEN, tier, frame)
          hold(sim, rod, lift, 200)
          const echoTop = rod.y - lift - ECHO_H
          put(sim, rod.x + 10, echoTop)
          for (let i = 0; i < 190; i++) {
            stepSim(sim, STILL)
            expect(feet(sim), `${tier} lift ${lift} from ${frame}, step ${i}`).toBeCloseTo(echoTop, 6)
          }
          expect(sim.deaths + sim.invuln).toBe(0)
        }
      }
    })
  }

  it('presses and squeezes nobody while an Echo draws it down', () => {
    let drawn = 0
    for (const tier of TIERS) {
      for (const lift of LIFTS) {
        for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
          const { sim, rod } = setUp(RODS, tier, frame)
          const floor = rod.y + rod.h
          put(sim, rod.x + 10, floor)
          sim.player.grounded = true
          // He stands under the head, and it is out past the spot the Echo takes.
          if (top(sim, rod) + rod.h > sim.player.y || pistonExtension(rod, sim.frames) <= lift) continue
          hold(sim, rod, lift, 240)
          drawn++
          while (pistonExtension(rod, sim.frames) > lift + 1e-6) {
            stepSim(sim, STILL)
            expect(sim.deaths + sim.invuln, `${tier} lift ${lift} from ${frame}`).toBe(0)
            expect(feet(sim)).toBe(floor)
          }
        }
      }
    }
    expect(drawn).toBeGreaterThan(100)
  })

  it('is part of the solver\'s state: the same frame with a freed rod and a free one are two states', () => {
    const { sim, rod } = setUp(OPEN, 'small', 0)
    hold(sim, rod, 4, 30)
    for (let i = 0; i < 45; i++) stepSim(sim, STILL)
    const { sim: free } = setUp(OPEN, 'small', 0)
    for (let i = 0; i < 45; i++) stepSim(free, STILL)
    free.field.airCharges = sim.field.airCharges
    expect(stateKey(sim)).not.toBe(stateKey(free))

    const copy = cloneSim(sim)
    for (let i = 0; i < 200; i++) stepSim(copy, STILL)
    for (let i = 0; i < 200; i++) stepSim(sim, STILL)
    for (let i = 0; i < 200; i++) stepSim(free, STILL)
    expect(stateKey(copy)).toBe(stateKey(sim))
    // Back on the clock there is nothing left to tell them apart.
    expect(stateKey(sim)).toBe(stateKey(free))
  })
})
