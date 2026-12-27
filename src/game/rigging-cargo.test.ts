import { describe, expect, it } from 'vitest'
import { profileRules } from '../levels/level-rules.ts'
import { JOINED_NETS, LEVEL_META, LEVEL_ROWS, SKY_ROWS } from '../levels/test/test-harbour-joined.level.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { ACCEL, CLIMB_SPEED, JUMP_OFF_VX, PLAYER_W, RUN_MAX, TILE, WALK_MAX } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { NIMBUS, parseLevel, SAW_BLADE, WATER, WIND_RIGHT } from '../physics/tilemap.ts'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { mulberry32 } from '../toolkit/fuzz.ts'
import { cloneSim, stateKey } from '../toolkit/reachability.ts'
import { DEFAULT_BINDINGS } from '../ui/bindings.ts'
import { createHeldKeys, pressKey, readLevelInput, releaseKey, type HeldKeys, type KeyEdge } from '../ui/level-input.ts'
import type { CargoSpec } from './cargo.ts'
import { SAW_CUT_F, WATER_PIP_FLOAT_PX_F, WIND_PIP_PX_F } from './forces.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from './sim.ts'

// Nets and moving cargo together, driven through the real fixed step with real inputs: no hand-set
// velocity, no hand-set `climb`. A test may put Pip on another spot before the first step.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const [FIRST, SECOND, LIFT] = [0, 1, 2]

/** The key a player holds for each part of an input. ArrowUp is up and jump at once; the pad has them apart. */
const KEYS = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: 'Space', sprint: 'ShiftLeft' } as const

interface Keyboard { readonly held: HeldKeys; readonly edge: KeyEdge }
/** The sims played over the raw keyboard path; every other one gets its input as written. */
const KEYBOARDS = new WeakMap<SimState, Keyboard>()

function onKeyboard(sim: SimState): SimState {
  KEYBOARDS.set(sim, { held: createHeldKeys(), edge: { jump: false, echo: false } })
  return sim
}

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  const board = KEYBOARDS.get(sim)
  if (board === undefined) {
    stepSim(sim, { ...IDLE, ...input })
    return
  }
  const { held, edge } = board
  for (const [part, code] of Object.entries(KEYS)) {
    const wanted = input[part as keyof typeof KEYS] === true
    if (wanted && !held.has(code)) pressKey(held, edge, DEFAULT_BINDINGS, code)
    else if (!wanted) releaseKey(held, code)
  }
  if (input.echoPressed === true) edge.echo = true
  stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge, sim.player.climb))
  Object.assign(edge, { jump: false, echo: false, jumpShared: false })
}

function until(sim: SimState, done: () => boolean, input: () => Partial<SimInput> = () => ({}), limit = 1200): void {
  for (let f = 0; f < limit; f++) {
    if (done()) return
    step(sim, input())
  }
  throw new Error(`not reached in ${limit} frames: x=${sim.player.x} y=${sim.player.y} frame=${sim.frames}`)
}

const feet = (sim: SimState): number => sim.player.y + sim.player.h
const inWall = (sim: SimState): boolean =>
  overlapsSolid({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, sim.map)

/** The room, with Pip on another spot if asked. Rows here count from under the open sky on top. */
function room(at?: { col: number; feetRow: number }): SimState {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, profileRules(LEVEL_META))
  if (at !== undefined) {
    sim.player.x = at.col * TILE + 2
    sim.player.y = (SKY_ROWS + at.feetRow) * TILE - sim.player.h
  }
  return sim
}

const NET_COL = 10

/** A net at column 10, rows 2 to 8, over a floor at row 12, with cargo and a few cells changed. */
function netWith(cargo: readonly CargoSpec[], cells: readonly (readonly [number, number, string])[] = [], net = [2, 8], more: SimRules = {}): SimState {
  const grid = Array.from({ length: 14 }, (_, row) => Array.from({ length: 30 }, (): string => (row >= 12 ? '#' : '.')))
  for (let row = net[0]; row <= net[1]; row++) grid[row][NET_COL] = 'R'
  grid[11][2] = 'S'
  grid[11][28] = 'F'
  for (const [col, row, ch] of cells) grid[row][col] = ch
  return createSim(parseLevel(grid.map((r) => r.join(''))), undefined, { momentumEcho: true, cargo, ...more })
}

/** Put Pip in front of the net with his feet at `y` and grab it: one frame with up, then he holds still. */
function hang(sim: SimState, y: number): void {
  sim.player.x = NET_COL * TILE + 2
  sim.player.y = y - sim.player.h + CLIMB_SPEED
  step(sim, { up: true })
  expect(sim.player.climb).toBe(true)
}

const lift = (extra: Partial<Extract<CargoSpec, { look: 'container' | 'pallet' }>> = {}): CargoSpec => ({
  look: 'container', finish: 'teal', col: 8, row: 10, cols: 5, rows: 2, path: { axis: 'y', tiles: -9, speed: 1, holdF: 20 }, ...extra,
})
const shuttle = (tiles = 8, row = 9, col = 8): CargoSpec => ({
  look: 'container', finish: 'teal', col, row, cols: 5, rows: 2, path: { axis: 'x', tiles, speed: 1, holdF: 20 },
})

/** Ride the shuttle from its own start until it moves at full speed. */
function rideShuttle(tiles: number): SimState {
  const sim = netWith([shuttle(tiles, 9, tiles > 0 ? 4 : 12)])
  sim.player.x = sim.cargo.cargo[0].x + 24
  sim.player.y = 9 * TILE - sim.player.h
  until(sim, () => sim.cargoRiding === 0 && sim.cargo.cargo[0].x !== sim.cargo.cargo[0].prevX)
  return sim
}

describe('from a moving deck to a net', () => {
  it.each([12, -12])('grabbing drops the deck’s speed: he does not slide along the net (deck goes %i tiles)', (tiles) => {
    const sim = rideShuttle(tiles)
    until(sim, () => sim.player.climb, () => ({ up: true }))
    expect(sim.cargoRiding).toBe(-1)
    expect(sim.player.vx).toBe(0)
    // He is eased onto the net at climb speed and then stays exactly where he is.
    for (let f = 0; f < 12; f++) step(sim)
    const [x, y] = [sim.player.x, sim.player.y]
    for (let f = 0; f < 60; f++) {
      step(sim)
      expect([sim.player.x, sim.player.y, sim.player.vx]).toEqual([x, y, 0])
    }
    expect(sim.player.climb).toBe(true)
  })

  it('letting go right after the grab falls straight down, and a jump off has the climb’s own speed', () => {
    for (const wait of [0, 1, 5]) {
      const sim = rideShuttle(12)
      until(sim, () => sim.player.climb, () => ({ up: true }))
      for (let f = 0; f < wait; f++) step(sim, { up: true })
      const x = sim.player.x
      const jumping = cloneSim(sim)
      step(sim, { down: true, jump: true, jumpPressed: true })
      expect(sim.player.climb).toBe(false)
      expect([sim.player.x, sim.player.vx]).toEqual([x, 0])

      const still = cloneSim(jumping)
      step(still, { jump: true, jumpPressed: true })
      expect([still.player.x, still.player.vx]).toEqual([x, 0])
      step(jumping, { left: true, jump: true, jumpPressed: true })
      expect(jumping.player.vx).toBeLessThan(0)
      expect(Math.abs(jumping.player.vx)).toBeLessThanOrEqual(JUMP_OFF_VX + ACCEL)
      expect(jumping.player.x - x).toBe(jumping.player.vx)
    }
  })
})

describe('from a net to a moving deck', () => {
  it('a net that ends at the deck’s top: he steps down onto it, is carried from the next frame on, and can grab it again', () => {
    for (const tiles of [12, -12]) {
      const sim = netWith([shuttle(tiles, 9, tiles > 0 ? 4 : 12)])
      hang(sim, 8 * TILE)
      const c = sim.cargo.cargo[0]
      until(sim, () => c.x !== c.prevX && c.x < sim.player.x - 20 && c.x + c.w > sim.player.x + 32)
      until(sim, () => sim.cargoRiding === 0, () => ({ down: true }), 24)
      expect(feet(sim)).toBe(c.y)
      const offset = sim.player.x - c.x
      for (let f = 0; f < 20; f++) {
        step(sim)
        expect(c.x).not.toBe(c.prevX)
        expect(sim.player.x - c.x).toBe(offset)
        expect(sim.player.vx).toBe(0)
      }
    }
    const back = rideShuttle(12)
    until(back, () => feet(back) < 5 * TILE, () => ({ up: true }))
    expect(back.player.climb).toBe(true)
  })

  it('a sideways step off the net walks on the deck without a jolt, whichever way it goes', () => {
    for (const tiles of [12, -12]) {
      const sim = netWith([shuttle(tiles, 9, tiles > 0 ? 4 : 12)], [], [2, 9])
      hang(sim, 9 * TILE)
      const c = sim.cargo.cargo[0]
      until(sim, () => c.x !== c.prevX && c.x < sim.player.x - 20 && c.x + c.w > sim.player.x + 32)
      expect(sim.player.climb).toBe(true)
      until(sim, () => !sim.player.climb, () => ({ right: true }))
      expect(sim.cargoRiding).toBe(0)
      for (let f = 0; f < 6; f++) {
        // Measured from the deck he only ever walks to the right, at no more than his own walk.
        expect(sim.player.vx).toBeGreaterThanOrEqual(0)
        expect(sim.player.vx).toBeLessThanOrEqual(WALK_MAX)
        const before = sim.player.x - c.x
        step(sim, { right: true })
        expect(sim.player.x - c.x).toBeGreaterThan(before)
      }
    }
  })
})

describe('the last rung over a moving deck', () => {
  it('pressing a direction while he climbs off the end gives no jolt against the deck', () => {
    for (const tiles of [12, -12]) {
      for (const dir of [-1, 1]) {
        const sim = netWith([shuttle(tiles, 9, tiles > 0 ? 4 : 12)])
        hang(sim, 8 * TILE)
        const c = sim.cargo.cargo[0]
        until(sim, () => c.x !== c.prevX && c.x < sim.player.x - 20 && c.x + c.w > sim.player.x + 32)
        until(sim, () => !sim.player.climb, () => ({ down: true }))
        until(sim, () => sim.cargoRiding === 0, () => ({ down: true, left: dir < 0, right: dir > 0 }), 8)
        // On the deck he moves the way he presses, slowly, not against it at the deck's speed.
        expect(sim.player.vx * dir, `deck ${tiles} key ${dir}`).toBeGreaterThan(0)
        expect(Math.abs(sim.player.vx)).toBeLessThanOrEqual(4 * ACCEL)
      }
    }
  })
})

describe('leaving a net with the real keys, ArrowUp being up and jump at once', () => {
  /** Step on for a while with the same keys: the highest his feet get above where they are now. */
  function rise(sim: SimState, input: Partial<SimInput>, frames = 12): number {
    const from = feet(sim)
    let top = from
    for (let f = 0; f < frames; f++) {
      step(sim, input)
      top = Math.min(top, feet(sim))
    }
    return from - top
  }

  it('stepping onto the lift at the top of its way with ArrowUp still held does not jump', () => {
    const sim = onKeyboard(room({ col: 40, feetRow: 9 }))
    const c = sim.cargo.cargo[LIFT]
    step(sim)
    until(sim, () => feet(sim) === (SKY_ROWS + 7) * TILE && c.y === feet(sim) && c.y === c.prevY, () => ({ up: true }))
    expect(sim.player.climb).toBe(true)
    until(sim, () => sim.cargoRiding === LIFT, () => ({ up: true, right: true }), 20)
    expect(rise(sim, { up: true, right: true })).toBe(0)
  })

  it('stepping onto an Echo’s top beside a net with ArrowUp still held does not jump', () => {
    const sim = onKeyboard(netWith([shuttle(4, 11, 20)], [], [6, 11]))
    sim.field.echoes.push({ x: (NET_COL + 1) * TILE, y: 6 * TILE, w: 32, h: 4, life: 240, maxLife: 240, vx: 0 })
    sim.player.x = NET_COL * TILE + 2
    sim.player.y = 8 * TILE - sim.player.h
    step(sim, { up: true })
    until(sim, () => feet(sim) === 6 * TILE, () => ({ up: true }), 40)
    until(sim, () => sim.player.grounded, () => ({ up: true, right: true }), 20)
    expect(sim.player.onPlatform).toBe(true)
    expect(rise(sim, { up: true, right: true })).toBe(0)
    // The rule for an Echo he jumps onto stays: jump still held on landing jumps again.
    until(sim, () => sim.player.vx === 0 && sim.player.grounded)
    step(sim, { jump: true })
    let landed = false
    for (let f = 0; f < 90 && !landed; f++) {
      step(sim, { jump: true })
      landed = sim.player.grounded
    }
    expect(landed && sim.player.onPlatform).toBe(true)
    expect(rise(sim, { jump: true })).toBeGreaterThan(8)
  })

  it('dropping with down and Space onto the deck under the net does not bounce him off it', () => {
    const sim = netWith([shuttle(12, 9, 4)])
    hang(sim, 7 * TILE)
    onKeyboard(sim)
    until(sim, () => sim.cargo.cargo[0].x < sim.player.x - 8 && sim.cargo.cargo[0].x + 80 > sim.player.x + 24)
    until(sim, () => sim.cargoRiding === 0, () => ({ down: true, jump: true }), 40)
    expect(rise(sim, { down: true, jump: true })).toBe(0)
  })
})

describe('what ends the letting go', () => {
  it('a jump pressed in the air after a drop is a jump again: held, it jumps on where he lands', () => {
    for (const again of [false, true]) {
      const sim = netWith([shuttle(12, 9, 4)])
      hang(sim, 5 * TILE)
      const c = sim.cargo.cargo[0]
      until(sim, () => c.x !== c.prevX && c.x < sim.player.x - 8 && c.x + c.w > sim.player.x + 48)
      step(sim, { down: true, jump: true, jumpPressed: true })
      step(sim, { jump: again, jumpPressed: again })
      // Long enough that the press itself is no longer buffered when he lands.
      let air = 0
      until(sim, () => sim.cargoRiding === 0, () => (air++, { jump: true }), 60)
      expect(air).toBeGreaterThan(8)
      const from = feet(sim)
      for (let f = 0; f < 6; f++) step(sim, { jump: true })
      expect(from - feet(sim) > 8, `pressed again: ${again}`).toBe(again)
    }
  })

  it('a warp does: what he lands on from the Echo is a landing like any other', () => {
    const sim = netWith([shuttle(12, 9, 4)], [], [2, 8], { warp: true })
    sim.field.echoes.push({ x: 13 * TILE, y: 7 * TILE, w: 32, h: 4, life: 240, maxLife: 240, vx: 0 })
    hang(sim, 5 * TILE)
    step(sim, { down: true, jump: true, jumpPressed: true, echoPressed: true, echoHeldF: 1 })
    expect([sim.player.letGo, sim.field.echoes.length]).toEqual([true, 1])
    for (let f = 2; f <= WARP_HOLD_F && sim.field.echoes.length > 0; f++) step(sim, { jump: true, echoHeldF: f })
    expect([sim.field.echoes.length, sim.player.letGo]).toEqual([0, false])
  })
})

describe('a hit that throws him off Nimbus and off the net', () => {
  /** The deck's place in its cycle when he is thrown, so that some of the runs meet it. */
  const PHASES = Array.from({ length: 27 }, (_, i) => i * 16)

  function thrown(deckRow: number, tiles: number, phase: number, y: number, keys: Partial<SimInput>): SimState {
    const deck = shuttle(tiles, deckRow, tiles > 0 ? 4 : 12)
    if (deck.look === 'ship') throw new Error('a ship has no phase')
    const sim = netWith([{ ...deck, path: { ...deck.path, phase } }], [[NET_COL, 5, SAW_BLADE], [26, 11, NIMBUS]], [2, 6])
    sim.frames = SAW_CUT_F
    hang(sim, y)
    sim.nimbus.mounted = true
    until(sim, () => !sim.nimbus.mounted, () => ({}), 200)
    expect(sim.player.vy).toBeLessThan(0)
    // The saw would cut him again at once; this is about the one hit.
    sim.invuln = 90
    step(sim, keys)
    return sim
  }

  it('does not jump on the deck he falls on because ArrowUp is still held from the climb', () => {
    const keys = { up: true, jump: true }
    let landings = 0
    for (const phase of PHASES) {
      const sim = thrown(9, 12, phase, 5.5 * TILE, keys)
      for (let f = 0; f < 90 && !sim.player.grounded; f++) step(sim, keys)
      if (sim.cargoRiding !== 0) continue
      landings++
      const from = feet(sim)
      for (let f = 0; f < 6; f++) step(sim, keys)
      expect(feet(sim), `phase ${phase}`).toBe(from)
    }
    expect(landings).toBeGreaterThan(3)
  })

  it('lands at the bounce’s peak with his speed over the ground', () => {
    let early = 0
    for (const tiles of [12, -12]) {
      // Two pixels into the blade's cell are its tolerance: from the third on it cuts.
      for (const phase of PHASES) for (let y = 5 * TILE + 3; y < 5 * TILE + 13; y++) {
        const sim = thrown(4, tiles, phase, y, {})
        const c = sim.cargo.cargo[0]
        for (let f = 0; f < 60 && !sim.player.grounded; f++) {
          const [vx, vy, letGo] = [sim.player.vx, sim.player.vy, sim.player.letGo]
          step(sim, { right: true })
          if (sim.cargoRiding !== 0 || c.x === c.prevX) continue
          if (letGo && vy >= 0 && vy <= CLIMB_SPEED) early++
          expect(sim.player.vx + c.x - c.prevX, `from y ${y}, deck ${tiles}`).toBeCloseTo(Math.min(vx + ACCEL, RUN_MAX))
        }
      }
    }
    expect(early).toBeGreaterThan(3)
  })
})

describe('a jump off a net that lands on a moving deck near its peak', () => {
  it('keeps his speed over the ground, in front of the net as anywhere else', () => {
    let early = 0
    for (const tiles of [12, -12]) {
      for (let y = 6 * TILE; y < 11 * TILE; y++) {
        const sim = netWith([shuttle(tiles, 5, tiles > 0 ? 4 : 12)], [], [2, 11])
        const c = sim.cargo.cargo[0]
        hang(sim, y)
        until(sim, () => c.x !== c.prevX && c.x < sim.player.x - 24 && c.x + c.w > sim.player.x + 36)
        step(sim, { jump: true, jumpPressed: true })
        for (let f = 0; f < 60 && !sim.player.grounded; f++) {
          const [vx, vy, lock] = [sim.player.vx, sim.player.vy, sim.player.climbLock]
          const right = vy > -1.5
          step(sim, { jump: true, right })
          if (sim.cargoRiding !== 0) continue
          if (lock && vy >= 0 && vy <= CLIMB_SPEED) early++
          expect(sim.player.vx + c.x - c.prevX, `from y ${y}, deck ${tiles}`).toBeCloseTo(Math.min(vx + (right ? ACCEL : 0), RUN_MAX))
        }
      }
    }
    expect(early).toBeGreaterThan(3)
  })
})

describe('a lift beside a climber', () => {
  it.each([false, true])('goes up and down past him and never moves him (solid %s)', (solid) => {
    const sim = netWith([lift({ solid })])
    hang(sim, 6 * TILE)
    const c = sim.cargo.cargo[0]
    const at = [sim.player.x, sim.player.y]
    let [above, below, over] = [0, 0, 0]
    for (let f = 0; f < 700; f++) {
      step(sim)
      expect([sim.player.x, sim.player.y]).toEqual(at)
      expect(sim.player.climb).toBe(true)
      if (c.y + c.h <= sim.player.y) above++
      else if (c.y >= feet(sim)) below++
      else over++
    }
    expect(Math.min(above, below, over)).toBeGreaterThan(30)
    expect(sim.deaths).toBe(0)
  })

  it('lets him climb up, jump off and drop while a solid container is over him', () => {
    for (const leave of [{ up: true }, { down: true }, { jump: true, jumpPressed: true }, { down: true, jumpPressed: true }, { right: true, jump: true, jumpPressed: true }]) {
      const sim = netWith([lift({ solid: true, rows: 3 })])
      hang(sim, 6 * TILE)
      const c = sim.cargo.cargo[0]
      until(sim, () => c.y < sim.player.y - 8 && c.y + c.h > feet(sim) + 8)
      const y = sim.player.y
      step(sim, leave)
      for (let f = 0; f < 30; f++) step(sim, { ...leave, jumpPressed: false })
      expect(Math.abs(sim.player.y - y)).toBeGreaterThan(16)
      expect(sim.deaths).toBe(0)
      expect(inWall(sim)).toBe(false)
    }
  })

  it('is the floor for a climber who climbs down onto it, on every frame it can meet him', () => {
    for (let wait = 0; wait < 60; wait++) {
      const sim = netWith([lift({ solid: wait % 2 === 0 })])
      hang(sim, 5 * TILE)
      const c = sim.cargo.cargo[0]
      until(sim, () => c.y < c.prevY)
      for (let f = 0; f < wait; f++) step(sim)
      if (c.y < feet(sim)) break
      until(sim, () => !sim.player.climb, () => ({ down: true }))
      expect(sim.cargoRiding, `after ${wait} frames`).toBe(0)
      step(sim)
      expect(feet(sim)).toBe(c.y)
    }
  })
})

describe('a moving Echo and a net', () => {
  /** Jump at the net from the left, place the Echo in the air and ride it. */
  function echoRide(): SimState {
    const sim = netWith([shuttle(4, 11, 20)], [], [5, 10])
    sim.player.x = 4 * TILE
    sim.player.y = 12 * TILE - sim.player.h
    until(sim, () => sim.player.x > 5 * TILE, () => ({ right: true }))
    step(sim, { right: true, jump: true, jumpPressed: true })
    until(sim, () => sim.player.vy >= 0, () => ({ right: true, jump: true }))
    step(sim, { right: true, echoPressed: true })
    until(sim, () => sim.player.grounded && sim.player.onPlatform)
    until(sim, () => sim.player.vx === 0)
    return sim
  }

  it('grabbing the net leaves the Echo cleanly, and climbing does not refill the charge', () => {
    const sim = echoRide()
    const echo = sim.field.echoes[0]
    expect(echo.vx).toBeGreaterThan(0)
    const speed = echo.vx
    expect(sim.field.airCharges).toBe(0)
    until(sim, () => sim.player.climb, () => ({ up: true }))
    for (let f = 0; f < 12; f++) step(sim)
    const [x, y, ex] = [sim.player.x, sim.player.y, echo.x]
    for (let f = 0; f < 20; f++) step(sim)
    expect([sim.player.x, sim.player.y, sim.player.vx]).toEqual([x, y, 0])
    expect(echo.x - ex).toBeCloseTo(20 * (speed ?? 0))
    for (let f = 0; f < 20; f++) step(sim, { up: true, echoPressed: f % 3 === 0 })
    expect(sim.player.climb).toBe(true)
    expect(sim.field.airCharges).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('a deck level with a climber’s feet does not refill the charge; standing on it does', () => {
    const sim = netWith([shuttle(12, 9, 4)], [], [2, 9])
    hang(sim, 9 * TILE)
    sim.field.airCharges = 0
    const c = sim.cargo.cargo[0]
    let under = 0
    for (let f = 0; f < 80; f++) {
      step(sim)
      if (feet(sim) === c.y && c.x < sim.player.x && c.x + c.w > sim.player.x + PLAYER_W) under++
      expect(sim.field.airCharges).toBe(0)
    }
    expect(under).toBeGreaterThan(20)
    until(sim, () => sim.cargoRiding === 0, () => ({ right: true }))
    expect(sim.field.airCharges).toBe(1)
  })
})

describe('forces and hits on a net beside cargo', () => {
  it('wind moves a climber by the wind alone and off the net’s side, and no deck speed is in it', () => {
    const wind = [4, 5, 6, 7].flatMap((row) => [9, 10, 11].map((col) => [col, row, WIND_RIGHT] as const)).filter(([col]) => col !== NET_COL)
    const sim = netWith([lift({ solid: true })], wind)
    hang(sim, 7 * TILE)
    let last = sim.player.x
    for (let f = 0; f < 700; f++) {
      step(sim)
      expect(sim.player.climb).toBe(true)
      expect(Math.abs(sim.player.x - last)).toBeLessThanOrEqual(CLIMB_SPEED + WIND_PIP_PX_F)
      expect(sim.player.vx).toBe(0)
      expect(sim.cargoRiding).toBe(-1)
      last = sim.player.x
    }
  })

  it('water floats a climber by its own lift alone while a deck passes', () => {
    // Net and water by turns: as Super he is tall enough to hold the one while he is in the other.
    const sim = netWith([lift({ solid: true })], [3, 5, 7].map((row) => [NET_COL, row, WATER] as const))
    sim.power = 'super'
    sim.player.h = 26
    hang(sim, 8 * TILE)
    let floated = 0
    for (let f = 0; f < 400 && sim.player.climb; f++) {
      const y = sim.player.y
      step(sim)
      if (!sim.player.climb) break
      expect([0, WATER_PIP_FLOAT_PX_F]).toContain(y - sim.player.y)
      if (y !== sim.player.y) floated++
      expect(sim.cargoRiding).toBe(-1)
    }
    expect(floated).toBeGreaterThan(20)
    expect(inWall(sim)).toBe(false)
  })

  it.each(['small', 'super'] as const)('a saw takes a %s climber off the net and leaves no deck or climb behind', (tier) => {
    const sim = netWith([lift()], [[NET_COL, 5, SAW_BLADE]])
    sim.frames = SAW_CUT_F
    if (tier === 'super') {
      sim.power = 'super'
      sim.player.h = 26
    }
    hang(sim, 5.5 * TILE)
    until(sim, () => sim.deaths > 0 || sim.invuln > 0)
    expect([sim.player.climb, sim.cargoRiding]).toEqual([false, -1])
    expect(sim.deaths).toBe(tier === 'small' ? 1 : 0)
    if (tier === 'super') {
      expect(sim.player.climbLock).toBe(true)
      expect(sim.player.vx).toBe(0)
    }
    until(sim, () => sim.player.grounded)
    expect(inWall(sim)).toBe(false)
  })

  it('a Hook-Gull that knocks him off beside a lift leaves him falling free, and the lift catches him then', () => {
    const sim = netWith([lift()], [[4, 3, 'k']])
    sim.power = 'super'
    sim.player.h = 26
    hang(sim, 5 * TILE)
    // The gull locks only onto a moving Echo's rider; here it is put on its way down, straight at him.
    const gull = sim.enemies.enemies.find((e) => e.kind === 'hook-gull')
    if (gull === undefined) throw new Error('no gull')
    Object.assign(gull, { x: sim.player.x - 40, y: sim.player.y - 40, dx: 2, dy: 2, dive: 60 })
    until(sim, () => sim.invuln > 0, undefined, 30)
    expect([sim.player.climb, sim.player.climbLock, sim.cargoRiding, sim.power]).toEqual([false, true, -1, 'small'])
    // The key he climbed with is still down when the lift catches him: it does not make him jump.
    until(sim, () => sim.cargoRiding === 0, () => ({ up: true, jump: true }))
    const top = feet(sim)
    for (let f = 0; f < 12; f++) step(sim, { jump: true })
    expect(top - feet(sim)).toBeLessThanOrEqual(12)
    expect(sim.cargoRiding).toBe(0)
    expect(sim.deaths).toBe(0)
    expect(inWall(sim)).toBe(false)
  })
})

describe('the solver’s state key with nets and cargo', () => {
  const place = (cargo: readonly CargoSpec[], net: boolean): SimState => {
    const sim = netWith(cargo, net ? [] : [2, 3, 4, 5, 6, 7, 8].map((row) => [NET_COL, row, '.'] as const))
    step(sim)
    return sim
  }
  const parts = (sim: SimState): number => stateKey(sim).split('|').length

  it('has a part for each only on a level that has it', () => {
    const [none, net, cargo, both] = [place([], false), place([], true), place([lift()], false), place([lift()], true)].map(parts)
    expect([net - none, cargo - none, both - none]).toEqual([1, 1, 2])
  })

  it('tells apart holding on, the lock after letting go, and where the lift is', () => {
    const at = (climb: boolean, climbLock: boolean, frames: number, letGo = false): string => {
      const sim = place([lift()], true)
      sim.player.climb = climb
      sim.player.climbLock = climbLock
      sim.player.letGo = letGo
      sim.frames += frames
      return stateKey(sim)
    }
    expect(new Set([at(false, false, 0), at(true, false, 0), at(false, true, 0), at(false, true, 0, true), at(true, false, 7)]).size).toBe(5)
  })
})

describe('the room `test-harbour-joined`', () => {
  /** Drive the four stations with one hand on the keys, as a player does, and call `seen` at each. */
  function play(sim: SimState, seen: (station: string) => void): void {
    const [first, second, solid] = [FIRST, SECOND, LIFT].map((i) => sim.cargo.cargo[i])
    // 1. Onto the container, and off it by the net.
    until(sim, () => first.x === first.prevX && first.x === 8 * TILE)
    until(sim, () => sim.cargoRiding === FIRST && sim.player.x > first.x + 20, () => ({ right: true }))
    until(sim, () => sim.player.climb, () => ({ up: sim.player.x + PLAYER_W > 14 * TILE + 2 }))
    seen('deck to net')
    until(sim, () => feet(sim) <= JOINED_NETS.up[1] * TILE, () => ({ up: true }))
    // 2. Over the quay, down the second net and onto the next container.
    until(sim, () => sim.player.x > 19.5 * TILE, () => ({ right: true }))
    until(sim, () => sim.player.climb, () => ({ right: true, up: sim.player.x + PLAYER_W > 21 * TILE + 2 }))
    for (let f = 0; f < 12; f++) step(sim)
    until(sim, () => feet(sim) > (SKY_ROWS + 10) * TILE, () => ({ down: true }))
    until(sim, () => second.x > second.prevX && second.x > 19.5 * TILE && second.x < 20.5 * TILE)
    until(sim, () => sim.cargoRiding === SECOND, () => ({ down: true }))
    seen('net to deck')
    until(sim, () => second.x === 28 * TILE)
    until(sim, () => sim.player.x > 35 * TILE, () => ({ right: true }))
    // 3. Up the net while the lift goes up past him, and down again over him.
    until(sim, () => solid.y === (SKY_ROWS + 11) * TILE && solid.y === solid.prevY)
    until(sim, () => sim.player.climb, () => ({ right: true, up: sim.player.x + PLAYER_W > 40 * TILE + 4 }))
    until(sim, () => feet(sim) < (SKY_ROWS + 8.6) * TILE, () => ({ up: true }))
    until(sim, () => solid.y < sim.player.y && solid.y + solid.h > feet(sim))
    seen('lift beside a net')
    until(sim, () => solid.y > solid.prevY && solid.y > feet(sim))
    expect(sim.player.climb).toBe(true)
    until(sim, () => feet(sim) <= JOINED_NETS.lift[1] * TILE, () => ({ up: true }))
    until(sim, () => sim.player.x > 44 * TILE, () => ({ right: true }))
    // 4. A running Echo to the net in the gap, and a jump off it.
    until(sim, () => sim.player.x > 47 * TILE, () => ({ right: true }))
    step(sim, { right: true, jump: true, jumpPressed: true })
    until(sim, () => sim.player.vy >= 0, () => ({ right: true, jump: true }))
    step(sim, { right: true, echoPressed: true })
    until(sim, () => sim.player.onPlatform)
    until(sim, () => sim.player.climb, () => ({ up: sim.player.x + PLAYER_W > 57 * TILE + 2 }))
    seen('Echo to net')
    until(sim, () => feet(sim) < (SKY_ROWS + 5) * TILE, () => ({ up: true }))
    step(sim, { right: true, jump: true, jumpPressed: true })
    until(sim, () => sim.goalReached, () => ({ right: true, jump: true }))
  }

  it.each(['pad', 'keyboard'])('is played from the spawn to the goal through all four stations without a death (%s)', (on) => {
    const sim = on === 'keyboard' ? onKeyboard(room()) : room()
    const stations: string[] = []
    play(sim, (station) => stations.push(station))
    expect(stations).toEqual(['deck to net', 'net to deck', 'lift beside a net', 'Echo to net'])
    expect(sim.deaths).toBe(0)
  })

  it('keeps a random player out of every wall, uncrushed and free to move, for 200,000 frames', () => {
    const starts = [
      { col: 5, feetRow: 11 }, { col: 14, feetRow: 8 }, { col: 21, feetRow: 9 }, { col: 33, feetRow: 11 },
      { col: 39, feetRow: 11 }, { col: 40, feetRow: 9 }, { col: 45, feetRow: 7 }, { col: 57, feetRow: 5 },
    ]
    const waterTop = LEVEL_ROWS.length * TILE
    const FRAMES = 2_000
    const count = { frames: 0, climbing: 0, riding: 0, deckToNet: 0, netToDeck: 0, engulfed: 0, echoToNet: 0 }
    for (let seed = 1; seed <= 112; seed++) {
      const random = mulberry32(seed)
      const sim = room(starts[seed % starts.length])
      let [dir, up, down, jump, run, wasUp] = [0, false, false, false, false, false]
      let deaths = 0
      for (let f = 0; f < FRAMES; f++) {
        if (random() < 0.05) dir = Math.floor(random() * 3) - 1
        if (random() < 0.05) up = random() < 0.6
        if (random() < 0.05) down = random() < 0.35
        if (random() < 0.03) run = !run
        // On every other run up is ArrowUp, which is held as jump too and pressed as one off the net.
        const arrow = seed % 2 === 1
        const held = jump || (arrow && wasUp)
        if (random() < 0.08) jump = !jump
        const holds = jump || (arrow && up)
        wasUp = up
        const before = { climb: sim.player.climb, ride: sim.cargoRiding, onEcho: sim.player.onPlatform && sim.cargoRiding < 0, bottom: feet(sim) }
        step(sim, { left: dir < 0, right: dir > 0, up, down, jump: holds, jumpPressed: holds && !held && (jump || !sim.player.climb), sprint: run, echoPressed: random() < 0.04 })
        if (sim.goalReached) break
        const why = `seed ${seed} frame ${f}`
        count.frames++
        if (sim.deaths > deaths) {
          // Only the water kills here: a death anywhere else would be a crush.
          expect(before.bottom, why).toBeGreaterThan(waterTop - 2 * TILE)
          deaths = sim.deaths
          const again = starts[Math.floor(random() * starts.length)]
          sim.player.x = again.col * TILE + 2
          sim.player.y = (SKY_ROWS + again.feetRow) * TILE - sim.player.h
          continue
        }
        if (inWall(sim)) throw new Error(`in a wall: ${why}`)
        const p = sim.player
        if (p.climb) {
          count.climbing++
          if (sim.cargoRiding !== -1 || p.vx !== 0 || p.vy !== 0) throw new Error(`climbs with a deck or a speed: ${why}`)
          const solid = sim.cargo.cargo[LIFT]
          if (p.x + PLAYER_W > solid.x && p.x < solid.x + solid.w && p.y < solid.y + solid.h && feet(sim) > solid.y) count.engulfed++
          if (before.ride >= 0) count.deckToNet++
          if (before.onEcho && !before.climb) count.echoToNet++
        }
        if (sim.cargoRiding >= 0) {
          count.riding++
          if (before.climb) count.netToDeck++
        }
        // Every so often: from exactly here, a jump to one side must move him.
        if (f % 100 === 99) {
          const tries: Partial<SimInput>[] = [{ left: true, jump: true, jumpPressed: true }, { right: true, jump: true, jumpPressed: true }]
          const moved = tries.map((keys) => {
            const probe = cloneSim(sim)
            let far = 0
            for (let k = 0; k < 40; k++) {
              step(probe, { ...keys, jumpPressed: keys.jumpPressed === true && k === 0 })
              far = Math.max(far, probe.deaths > sim.deaths || probe.goalReached ? TILE : Math.abs(probe.player.x - p.x) + Math.abs(probe.player.y - p.y))
            }
            return far
          })
          expect(Math.max(...moved), `stuck: ${why}`).toBeGreaterThan(8)
        }
      }
    }
    expect(count.frames).toBeGreaterThanOrEqual(200_000)
    expect(count.climbing).toBeGreaterThan(10_000)
    expect(count.riding).toBeGreaterThan(2_000)
    expect(Math.min(count.deckToNet, count.netToDeck, count.echoToNet, count.engulfed)).toBeGreaterThan(20)
  }, 60_000)
})
