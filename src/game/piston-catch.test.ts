import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { placeEcho } from '../echo/echo.ts'
import { heightOf } from './power.ts'
import {
  pistonBox,
  PISTON_CYCLE_F,
  PISTON_EXTEND_PX,
  PISTON_HALF_F,
  PISTON_W,
  type Prop,
} from './props.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// A rising head travels 0.8 px a step. A falling Pip whose feet it passes between two steps used to
// fall through the machine, because `moveBox` reads a top he is already below as no surface at all.
// Every case here is a sweep through the real `stepSim`: one start frame proves nothing.

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}
const JUMP: SimInput = { ...STILL, jump: true, jumpPressed: true }
const HOLD: SimInput = { ...STILL, jump: true }

const TIERS = ['small', 'super'] as const
type Tier = (typeof TIERS)[number]

const EMPTY = '..............'
const FLOOR = '##############'
const SPAWNS = 'S............F'

/** One rod in open air, rest head at y 160, with 16 px of air between its foot and the floor. */
const OPEN = parseLevel([...Array<string>(11).fill(EMPTY), '....p.........', SPAWNS, FLOOR])
/** The same rod under a slab at y 96..112, 48 px over its rest head: the stroke just fits. */
const SLAB = parseLevel([...Array<string>(6).fill(EMPTY), '...####.......', ...Array<string>(4).fill(EMPTY), '....p.........', SPAWNS, FLOOR])
/** A rod bolted to the walkway itself, so its body fills the cells a walker stands in. */
const GROUNDED = parseLevel([...Array<string>(12).fill(EMPTY), 'S...p........F', FLOOR])
/** Two flush rods in step, and two half a cycle apart. */
const IN_STEP = parseLevel([...Array<string>(11).fill(EMPTY), '....p.p.......', SPAWNS, FLOOR])
const OPPOSED = parseLevel([...Array<string>(11).fill(EMPTY), '....p.q.......', SPAWNS, FLOOR])
const OPPOSED_SWAPPED = parseLevel([...Array<string>(11).fill(EMPTY), '....q.p.......', SPAWNS, FLOOR])

function rods(sim: SimState): Prop[] {
  return sim.props.props.filter((p) => p.kind === 'piston')
}

function feet(sim: SimState): number {
  return sim.player.y + sim.player.h
}

function over(sim: SimState, rod: Prop): boolean {
  return sim.player.x + PLAYER_W > rod.x && sim.player.x < rod.x + rod.w
}

function start(map: TileMap, tier: Tier, frame: number, x: number, feetY: number): SimState {
  const sim = createSim(map)
  sim.power = tier
  sim.player.h = heightOf(tier)
  sim.frames = frame
  sim.player.x = x
  sim.player.y = feetY - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = false
  return sim
}

interface Tally {
  landed: number
  missed: number
  /** The same two counts for the steps on which the head was rising. */
  risingLanded: number
  risingMissed: number
}

/** Step once, and count each head his feet met: they were at or above it, and now stand on it or are under it. */
function stepCounting(sim: SimState, input: SimInput, tally: Tally): boolean {
  const airborne = !sim.player.grounded
  const feetBefore = feet(sim)
  const tops = rods(sim).map((rod) => pistonBox(rod, sim.frames).y)
  stepSim(sim, input)
  let met = false
  rods(sim).forEach((rod, i) => {
    if (!airborne || !over(sim, rod) || feetBefore > tops[i] + 1e-6) return
    const top = pistonBox(rod, sim.frames).y
    const under = feet(sim) > top + 1e-6
    const on = Math.abs(feet(sim) - top) <= 1e-6 && sim.player.grounded
    if (!under && !on) return
    met = true
    const rising = top < tops[i]
    if (under) tally.missed++
    else tally.landed++
    if (rising && under) tally.risingMissed++
    if (rising && on) tally.risingLanded++
  })
  return met
}

function newTally(): Tally {
  return { landed: 0, missed: 0, risingLanded: 0, risingMissed: 0 }
}

/** The sweep's drop heights, in pixels over the highest head: a quarter of the 5 tiles in each test. */
const DROPS = [[1, 20], [21, 40], [41, 60], [61, 80]] as const

/** Drop from every pixel of a range over the highest head, on every frame of the cycle. */
function dropSweep(map: TileMap, tier: Tier, x: (rod: Prop) => number, [from, to]: readonly [number, number]): Tally {
  const tally = newTally()
  for (let drop = PISTON_EXTEND_PX + from; drop <= PISTON_EXTEND_PX + to; drop++) {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
      const rod = rods(createSim(map))[0]
      const sim = start(map, tier, frame, x(rod), rod.y - drop)
      for (let i = 0; i < 80; i++) if (stepCounting(sim, STILL, tally)) break
    }
  }
  return tally
}

const centred = (rod: Prop): number => rod.x + (PISTON_W - PLAYER_W) / 2
/** Astride the edge two flush rods share. */
const astride = (rod: Prop): number => rod.x + PISTON_W - PLAYER_W / 2

describe('a falling Pip lands on a piston head whatever frame he meets it on', () => {
  it('covers every pixel up to 5 tiles', () => {
    const drops = DROPS.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i))
    expect(drops).toEqual(Array.from({ length: 80 }, (_, i) => i + 1))
  })

  for (const tier of TIERS) {
    for (const range of DROPS) {
      const drops = `dropped from ${range[0]} to ${range[1]} px`
      it(`${tier}, ${drops}: no height and no start frame falls through`, () => {
        const tally = dropSweep(OPEN, tier, centred, range)
        expect(tally.landed + tally.missed).toBe(20 * PISTON_CYCLE_F)
        expect(tally.risingLanded).toBeGreaterThan(250)
        expect(tally.missed, JSON.stringify(tally)).toBe(0)
      })

      it(`${tier}, ${drops}: nor astride two rods in step`, () => {
        const tally = dropSweep(IN_STEP, tier, astride, range)
        // He meets both heads at once.
        expect(tally.landed + tally.missed).toBe(2 * 20 * PISTON_CYCLE_F)
        expect(tally.missed, JSON.stringify(tally)).toBe(0)
      })
    }
  }
})

describe('what follows the catch', () => {
  it('carries him by the head alone afterwards — his feet stay on it for a whole cycle', () => {
    const off: string[] = []
    for (const tier of TIERS) {
      for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
        const sim = start(OPEN, tier, frame, 0, 0)
        const rod = rods(sim)[0]
        sim.player.x = centred(rod)
        sim.player.y = rod.y - PISTON_EXTEND_PX - 20 - sim.player.h
        for (let i = 0; i < 80 && !sim.player.grounded; i++) stepSim(sim, STILL)
        for (let i = 0; i < PISTON_CYCLE_F; i++) {
          stepSim(sim, STILL)
          // Written so that a NaN counts as a fault too.
          if (!(Math.abs(feet(sim) - pistonBox(rod, sim.frames).y) < 5e-7)) off.push(`${tier} from ${frame}, step ${i}`)
        }
      }
    }
    expect(off).toEqual([])
  })

  it('hands a rider astride two rods half a cycle apart to whichever is rising, in either order', () => {
    for (const map of [OPPOSED, OPPOSED_SWAPPED]) {
      for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
        const sim = start(map, 'small', frame, 0, 0)
        const pair = rods(sim)
        sim.player.x = Math.max(pair[0].x, pair[1].x) - PLAYER_W / 2
        sim.player.y = pair[0].y - PISTON_EXTEND_PX - 20 - sim.player.h
        for (let i = 0; i < 2 * PISTON_CYCLE_F; i++) {
          stepSim(sim, STILL)
          const top = Math.min(...pair.map((rod) => pistonBox(rod, sim.frames).y))
          expect(feet(sim), `from ${frame}, step ${i}`).toBeLessThanOrEqual(top + 1e-6)
        }
        expect(sim.deaths).toBe(0)
      }
    }
  })

  it('never lifts him into a ceiling', () => {
    const slabBottom = 7 * TILE
    let caught = 0
    for (const tier of TIERS) {
      for (let gap = 0; gap < 20; gap += 0.25) {
        for (let frame = 0; frame < PISTON_HALF_F; frame++) {
          const sim = start(SLAB, tier, frame, 0, 0)
          const rod = rods(sim)[0]
          sim.player.x = centred(rod)
          sim.player.y = slabBottom + gap
          for (let i = 0; i < PISTON_HALF_F; i++) {
            stepSim(sim, STILL)
            if (sim.deaths > 0 || sim.invuln > 0) break
            const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
            expect(overlapsSolid(box, SLAB), `${tier} gap ${gap} from ${frame}, step ${i}`).toBe(false)
            if (sim.player.grounded) caught++
          }
        }
      }
    }
    expect(caught).toBeGreaterThan(0)
  })

  it('lands him on a rod an Echo holds down, and keeps him on it', () => {
    const under: string[] = []
    for (let drop = 0; drop < 16; drop++) {
      for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
        const sim = start(OPEN, 'small', frame, 0, 0)
        const rod = rods(sim)[0]
        // The Echo's top is 40 px over the rest head, so the rod stops 36 px up, at its underside.
        expect(placeEcho(sim.field, { x: centred(rod), y: rod.y - 40 - sim.player.h, w: PLAYER_W, h: sim.player.h }, sim.map)).toBe(true)
        sim.player.x = centred(rod)
        sim.player.y = rod.y - 36 - drop - sim.player.h
        for (let i = 0; i < PISTON_CYCLE_F; i++) {
          stepSim(sim, STILL)
          if (!(feet(sim) <= pistonBox(rod, sim.frames).y + 1e-6)) under.push(`drop ${drop} from ${frame}, step ${i}`)
        }
      }
    }
    expect(under).toEqual([])
  })
})

describe('what the catch leaves alone (controls)', () => {
  it('a jump from below still passes up through a rising head', () => {
    let inside = 0
    for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
      const sim = start(OPEN, 'small', frame, 0, 13 * TILE)
      const rod = rods(sim)[0]
      sim.player.x = centred(rod)
      sim.player.grounded = true
      for (let i = 0; i < 40; i++) {
        const top = pistonBox(rod, sim.frames).y
        const before = feet(sim)
        stepSim(sim, i === 0 ? JUMP : HOLD)
        if (sim.deaths > 0) break
        // While he and the head both rise with his feet below its top, only his own speed moves him.
        if (before <= top || sim.player.vy >= 0 || pistonBox(rod, sim.frames).y >= top) continue
        expect(feet(sim) - before, `from ${frame}, step ${i}`).toBeCloseTo(sim.player.vy, 6)
        inside++
      }
    }
    expect(inside).toBeGreaterThan(1000)
  })

  it('a player on the floor inside the column stays on the floor while the head rises', () => {
    for (const tier of TIERS) {
      const sim = start(GROUNDED, tier, 0, 0, 13 * TILE)
      sim.player.x = centred(rods(sim)[0])
      sim.player.grounded = true
      for (let i = 0; i < PISTON_HALF_F; i++) {
        stepSim(sim, STILL)
        expect(feet(sim), `${tier} step ${i}`).toBe(13 * TILE)
      }
    }
  })
})
