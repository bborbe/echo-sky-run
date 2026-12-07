import { describe, expect, it } from 'vitest'
import { placeEcho } from '../echo/echo.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS, WINDMILL_GYM_COLS } from '../levels/test/test-windmill-gym.level.ts'
import { heightOf, INVULN_F } from './power.ts'
import { WINDMILL_CYCLE_F, WINDMILL_RADIUS, windmillTreadBox, type Prop } from './props.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// The windmill gym's own tests: one per interaction the room shows, each driven through the real
// `stepSim` seam — never a prop function in isolation. The room is `test-windmill-gym.level.ts` and
// its stations are documented there; the columns below are that file's.

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}
const RIGHT: SimInput = { ...STILL, right: true }

const GYM = parseLevel(LEVEL_ROWS)
/** The walkway's floor top: row 10, the row every wheel in the gym stands over. */
const FLOOR_TOP = 10 * TILE
/** Station 1's hub cell top: row 5. The hub's own box is 16 px from here. */
const HUB_TOP = 5 * TILE
/** The station-3 crest wall's left face: col 37. */
const CREST_WALL_X = 37 * TILE

function wheelAt(sim: SimState, col: number): Prop {
  const prop = sim.props.props.find((p) => p.kind === 'windmill' && p.x === col * TILE)
  if (prop === undefined) throw new Error(`no windmill at col ${col}`)
  return prop
}

/** The tread Pip stands on after his step, or -1 — read from the sim, not recomputed. */
function ridingNow(sim: SimState): number {
  return sim.riding
}

/** The index `sim.riding` must be inside for the wheel at `col`: four treads per wheel, in prop order. */
function treadRange(sim: SimState, col: number): [number, number] {
  const wheels = sim.props.props.filter((p) => p.kind === 'windmill')
  const wheel = wheels.indexOf(wheelAt(sim, col))
  return [wheel * 4, wheel * 4 + 3]
}

/** Put Pip's feet on tread `k` of `prop` at `frame`, centred on it and at rest. */
function standOnTread(sim: SimState, prop: Prop, frame: number, k: number): void {
  const tread = windmillTreadBox(prop, frame, k)
  sim.player.x = tread.x + tread.w / 2 - PLAYER_W / 2
  sim.player.y = tread.y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
}

/** Put Pip on the walkway floor of `col`, centred in the tile. */
function standOnFloor(sim: SimState, col: number): void {
  sim.player.x = col * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = FLOOR_TOP - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

describe('1 — ride a tread upward, carried the full arc', () => {
  it('takes Pip up the rising side and over the crest without sliding off the 32 px top', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[0])
    standOnTread(sim, wheel, 0, 2) // 9 o'clock: the rising side at frame 0

    let crest = Number.POSITIVE_INFINITY
    let low = Number.NEGATIVE_INFINITY
    const [first, last] = treadRange(sim, WINDMILL_GYM_COLS[0])

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
      stepSim(sim, STILL)
      const tread = windmillTreadBox(wheel, sim.frames, 2)
      const feet = sim.player.y + sim.player.h
      // He is on the wheel's own tread, not another wheel's, on every frame.
      expect(ridingNow(sim), `frame ${sim.frames}`).toBeGreaterThanOrEqual(first)
      expect(ridingNow(sim), `frame ${sim.frames}`).toBeLessThanOrEqual(last)
      // His feet track the tread's top: never falling through it, never floating free.
      expect(feet, `frame ${sim.frames}`).toBeLessThanOrEqual(tread.y + 0.05)
      expect(feet, `frame ${sim.frames}`).toBeGreaterThanOrEqual(tread.y - 0.05)
      crest = Math.min(crest, feet)
      low = Math.max(low, feet)
    }

    // The arc: the crest is a radius above the hub centre, the bottom a radius below it.
    expect(crest).toBeLessThanOrEqual(5 * TILE + 8 - WINDMILL_RADIUS + 0.5)
    expect(low).toBeGreaterThanOrEqual(5 * TILE + 8 + WINDMILL_RADIUS - 0.5)
    expect(sim.deaths).toBe(0)
  })
})

describe('2 — ride a tread downward onto the floor it meets', () => {
  it('sets the rider on the wall top behind the sinking crest, never through it', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[1])
    standOnTread(sim, wheel, 0, 2)

    let crest = Number.POSITIVE_INFINITY
    let pastCrest = false
    let lowest = Number.NEGATIVE_INFINITY
    for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
      stepSim(sim, STILL)
      const feet = sim.player.y + sim.player.h
      crest = Math.min(crest, feet)
      if (feet <= 2 * TILE + 0.5) pastCrest = true
      if (pastCrest) lowest = Math.max(lowest, feet)
    }

    // The crest tops out one row above the wall, and the descent seats him on the wall's top row.
    expect(crest).toBeCloseTo(2 * TILE - 8, 0)
    expect(lowest).toBeLessThanOrEqual(2 * TILE + 0.5) // never below the wall top
    expect(sim.player.y + sim.player.h).toBeCloseTo(2 * TILE, 6)
    expect(ridingNow(sim)).toBe(-1)
    expect(sim.player.grounded).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('3 — step off at the top and at the bottom onto solid ground', () => {
  it('leaves the rider standing on tiles when the crest tread is gone from under him', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[1])
    standOnTread(sim, wheel, 0, 2)

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) stepSim(sim, STILL)

    expect(sim.player.onPlatform).toBe(false)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBeCloseTo(2 * TILE, 6)
    expect(sim.deaths).toBe(0)
  })

  it('lets him walk off the low tread onto the walkway floor, with no fall through the world', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[0])
    standOnTread(sim, wheel, 0, 2)

    // Three quarters of a turn puts tread 2 at the bottom of the wheel.
    for (let i = 0; i < 225; i++) stepSim(sim, STILL)
    expect(sim.player.y + sim.player.h).toBeCloseTo(5 * TILE + 8 + WINDMILL_RADIUS, 0)

    for (let i = 0; i < 40; i++) stepSim(sim, RIGHT)

    expect(ridingNow(sim)).toBe(-1)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBeCloseTo(FLOOR_TOP, 6)
    expect(sim.deaths).toBe(0)
  })
})

describe('4 — stand on the hub', () => {
  // Decided 2026-12-07 (the hub decision task): the hub stays scenery. The rule is deliberate —
  // `props.ts` says "nothing but a tread is stood on", and the lift rewrite (2ae085d) dropped the
  // pre-lift solid hub on purpose — and a solid hub was measured to shortcut 1-3: it sits in open air
  // three columns off the mill wall, and a solid one is a foothold the autopilot uses (sprint clear
  // 2023 → 1872 f, replay 1828 → 1794 f). The game description says the same. This test pins it.
  it('drops a player standing on the hub through it to the floor, per the scenery rule', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[0])
    // The hub is the wheel's own 16 × 16 box. Stand on its top.
    sim.player.x = wheel.x + (wheel.w - PLAYER_W) / 2
    sim.player.y = HUB_TOP - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true

    for (let i = 0; i < 60; i++) stepSim(sim, STILL)

    // Through the hub, onto the walkway: no hub collision box exists to stop him.
    expect(sim.player.y + sim.player.h).toBeCloseTo(FLOOR_TOP, 6)
    expect(sim.player.grounded).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('5 — a tread carries Pip into a wall', () => {
  it('stops him at the crest wall while the tread moves on beneath, never through it', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[2])
    standOnTread(sim, wheel, 0, 2)

    let closest = Number.NEGATIVE_INFINITY
    for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
      stepSim(sim, STILL)
      const right = sim.player.x + PLAYER_W
      // The wall face is a hard limit: he is stopped at it and never enters the wall.
      expect(right, `frame ${sim.frames}`).toBeLessThanOrEqual(CREST_WALL_X + 0.5)
      closest = Math.max(closest, right)
    }

    // He actually reached the wall (the crest carried him into it), and it stopped him.
    expect(closest).toBeGreaterThanOrEqual(CREST_WALL_X - 1)
    expect(sim.deaths).toBe(0)
  })
})

describe('6 — the Echo ghost platform on a moving tread', () => {
  it('seats a rider on an Echo top instead of carrying him down through it', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[3])
    standOnTread(sim, wheel, 0, 2)

    // An Echo exactly where tread 2 is a quarter turn later — the 3 o'clock spot on the descending
    // side. The rider reaches it on the way down.
    const target = windmillTreadBox(wheel, 150, 2)
    const placed = placeEcho(sim.field, { x: target.x + 10, y: target.y - 14, w: PLAYER_W, h: 14 }, sim.map)
    expect(placed).toBe(true)
    const echo = sim.field.echoes[0]
    const echoTop = echo.y
    expect(echoTop).toBeCloseTo(target.y, 6)

    let seated = false
    for (let i = 0; i < WINDMILL_CYCLE_F && sim.field.echoes.length > 0; i++) {
      stepSim(sim, STILL)
      const feet = sim.player.y + sim.player.h
      const over = sim.player.x + PLAYER_W > echo.x + 0.5 && sim.player.x < echo.x + echo.w - 0.5
      if (over) {
        // The one-way top holds: the descending carry never passes below it.
        expect(feet, `frame ${sim.frames}`).toBeLessThanOrEqual(echoTop + 0.5)
        if (Math.abs(feet - echoTop) <= 0.5) seated = true
      }
    }

    // The descending tread set him on the Echo's top rather than through it.
    expect(seated).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('carries a player standing on an Echo when a rising tread passes through it', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[3])
    // An Echo at the 9 o'clock tread's frame-0 spot, and Pip standing on it.
    const tread = windmillTreadBox(wheel, 0, 2)
    sim.field.echoes.push({ x: tread.x, y: tread.y, w: 32, h: 4, life: 240, maxLife: 240 })
    sim.player.x = tread.x + tread.w / 2 - PLAYER_W / 2
    sim.player.y = tread.y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0

    stepSim(sim, STILL)

    // The rising tread takes him off the Echo, and he rides it from there.
    expect(ridingNow(sim)).toBeGreaterThanOrEqual(treadRange(sim, WINDMILL_GYM_COLS[3])[0])
    expect(ridingNow(sim)).toBeLessThanOrEqual(treadRange(sim, WINDMILL_GYM_COLS[3])[1])
    expect(sim.player.y + sim.player.h).toBeCloseTo(windmillTreadBox(wheel, sim.frames, 2).y, 6)
    expect(sim.deaths).toBe(0)
  })
})

describe('7 — the blade passes through Pip (recorded gap, not a fix)', () => {
  // The blade hazard is not wired: commit 2ae085d ("Make the windmill a lift") replaced the hazard
  // with four rideable treads and removed `windmillBladeHits`, and nothing on the wheel hurts. This
  // test pins today's behaviour so the gap is visible rather than silently green; wiring a hazard is
  // [[Wire the Echo Sky Run Windmill Blade Hazard Into the Simulation]]'s decision, not this gym's.
  it('leaves a player standing in the blade path unharmed for a full revolution', () => {
    const sim = createSim(GYM)
    standOnFloor(sim, WINDMILL_GYM_COLS[0]) // under the hub, inside the wheel's disc

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) stepSim(sim, STILL)

    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
    expect(sim.invuln).toBe(0)
    expect(sim.player.y + sim.player.h).toBeCloseTo(FLOOR_TOP, 6)
  })
})

describe('8 — the whole 300-frame cycle, Small and Super', () => {
  it('keeps a Small rider on his tread for the full revolution with no drop and no double carry', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[0])
    standOnTread(sim, wheel, 0, 2)

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
      const before = windmillTreadBox(wheel, sim.frames, 2)
      const px = sim.player.x
      const py = sim.player.y
      stepSim(sim, STILL)
      const after = windmillTreadBox(wheel, sim.frames, 2)
      // He moves exactly as far as his tread does — one carry, never two.
      expect(Math.abs(sim.player.x - px - (after.x - before.x)), `frame ${sim.frames}`).toBeLessThanOrEqual(0.05)
      expect(Math.abs(sim.player.y - py - (after.y - before.y)), `frame ${sim.frames}`).toBeLessThanOrEqual(0.05)
    }
    expect(sim.deaths).toBe(0)
  })

  it('keeps a Super rider on his tread for the full revolution', () => {
    const sim = createSim(GYM)
    sim.power = 'super'
    sim.player.h = heightOf('super')
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[0])
    standOnTread(sim, wheel, 0, 2)

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
      stepSim(sim, STILL)
      const tread = windmillTreadBox(wheel, sim.frames, 2)
      expect(sim.player.y + sim.player.h, `frame ${sim.frames}`).toBeCloseTo(tread.y, 4)
    }
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBe(0)
    expect(INVULN_F).toBeGreaterThan(0)
  })

  it('returns every tread to its starting phase after 300 frames, and repeats deterministically', () => {
    const sim = createSim(GYM)
    const wheel = wheelAt(sim, WINDMILL_GYM_COLS[0])
    for (let k = 0; k < 4; k++) {
      const start = windmillTreadBox(wheel, 0, k)
      const end = windmillTreadBox(wheel, WINDMILL_CYCLE_F, k)
      expect(end.x).toBeCloseTo(start.x, 6)
      expect(end.y).toBeCloseTo(start.y, 6)
    }

    const run = (): number[] => {
      const s = createSim(GYM)
      const w = wheelAt(s, WINDMILL_GYM_COLS[0])
      standOnTread(s, w, 0, 2)
      const out: number[] = []
      for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
        stepSim(s, STILL)
        out.push(s.player.x, s.player.y)
      }
      return out
    }
    expect(run()).toEqual(run())
  })
})

describe('the room holds more than one wheel', () => {
  it('maps a rider on either wheel to that wheel\'s own treads, not the other\'s', () => {
    const first = createSim(GYM)
    const firstWheel = wheelAt(first, WINDMILL_GYM_COLS[0])
    standOnTread(first, firstWheel, 0, 2)
    stepSim(first, STILL)
    const [a0, a1] = treadRange(first, WINDMILL_GYM_COLS[0])
    expect(ridingNow(first)).toBeGreaterThanOrEqual(a0)
    expect(ridingNow(first)).toBeLessThanOrEqual(a1)

    const second = createSim(GYM)
    const secondWheel = wheelAt(second, WINDMILL_GYM_COLS[1])
    standOnTread(second, secondWheel, 0, 2)
    stepSim(second, STILL)
    const [b0, b1] = treadRange(second, WINDMILL_GYM_COLS[1])
    expect(ridingNow(second)).toBeGreaterThanOrEqual(b0)
    expect(ridingNow(second)).toBeLessThanOrEqual(b1)

    // The two ranges are disjoint: the single global index still names the right wheel.
    expect(a1).toBeLessThan(b0)
  })
})
