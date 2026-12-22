import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { ECHO_H, placeEcho } from '../echo/echo.ts'
import { LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { cloneSim, stateKey } from '../toolkit/reachability.ts'
import { NO_ASSISTS } from './assists.ts'
import { heightOf } from './power.ts'
import { createPiston, pistonBox, pistonExtension, PISTON_CYCLE_F, PISTON_STEP_PX, PISTON_W, type Prop } from './props.ts'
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
const BARON = parseLevel(BARON_ROWS)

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
  /** Steps on which a head moved further than a rod travels in a frame. */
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
    stepSim(sim, i === 0 ? first : STILL)
    rods.forEach((rod, k) => {
      if (Math.abs(top(sim, rod) - tops[k]) > PISTON_STEP_PX + 1e-6) out.jumps++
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
    it(`${tier}: it expires under a standing Pip, or while he falls to it — the head never passes him`, () => {
      const outcomes: Outcome[] = []
      for (const lift of LIFTS) {
        for (const drop of [0, 7, 30]) {
          for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
            const { sim, rod } = setUp(OPEN, tier, frame)
            hold(sim, rod, lift, 12)
            put(sim, rod.x + 10, rod.y - lift - ECHO_H - drop)
            if (isUnder(sim, rod)) continue
            outcomes.push(watch(sim, 2 * PISTON_CYCLE_F))
          }
        }
      }
      expect(outcomes.length).toBeGreaterThan(1500)
      expect(tally(outcomes)).toEqual({ runs: outcomes.length, jumped: 0, passed: 0, hurt: 0 })
    })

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

    it(`${tier}: it expires over either of the Baron's phase-2 rods`, () => {
      const outcomes: Outcome[] = []
      for (const index of [0, 1]) {
        for (const lift of LIFTS) {
          for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
            const { sim, rod } = setUp(BARON, tier, frame, index)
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
      outcomes.push(watch(sim, 120))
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

  it('is not pulled down by an Echo placed under a head that is already out, and is held by it next time', () => {
    for (const lift of LIFTS) {
      for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
        const { sim, rod } = setUp(OPEN, 'small', frame)
        put(sim, rod.x + 10, top(sim, rod))
        hold(sim, rod, lift, 240)
        const outcome = watch(sim, PISTON_CYCLE_F)
        expect(outcome, `lift ${lift} from ${frame}`).toEqual({ jumps: 0, passed: 0, hurt: false })
        for (let i = 0; i < 100; i++) {
          stepSim(sim, STILL)
          expect(pistonExtension(rod, sim.frames)).toBeLessThanOrEqual(lift + 1e-6)
        }
      }
    }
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
