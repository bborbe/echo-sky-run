import { describe, expect, it } from 'vitest'
import { CARGO, CARGO_YARD, LEVEL_ROWS } from '../levels/test/test-cargo.level.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W, SPRINT_MAX, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { cloneSim, stateKey } from '../toolkit/reachability.ts'
import { cargoOffset, cargoPeriodF, createCargoField, type CargoPath, type CargoSpec } from './cargo.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// Moving cargo, driven through the real fixed step with real inputs: no hand-set velocity, no hand-set
// `grounded`. A test may put Pip on another spot of the room before the first step, which is what the
// `?x=&y=` spawn URL does.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const [SHUTTLE, LIFT, HOIST, CRAB_DECK] = [0, 1, 2, 3]

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** Step until `done`, and fail loudly when it never comes. */
function until(sim: SimState, done: () => boolean, input: () => Partial<SimInput> = () => ({}), limit = 900): number {
  for (let f = 0; f < limit; f++) {
    if (done()) return f
    step(sim, input())
  }
  throw new Error(`not reached in ${limit} frames: x=${sim.player.x} y=${sim.player.y} frame=${sim.frames}`)
}

function yard(at?: { x: number; y: number }): SimState {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, { momentumEcho: true, cargo: CARGO })
  if (at !== undefined) {
    sim.player.x = at.x
    sim.player.y = at.y
  }
  return sim
}

/** Walk onto a piece of cargo and stop on it. */
function board(sim: SimState, index: number): void {
  const c = sim.cargo.cargo[index]
  until(sim, () => sim.player.x > c.x + 16, () => ({ right: true }))
  until(sim, () => sim.player.vx === 0)
  expect(sim.cargoRiding).toBe(index)
}

const DOCK_Y = 11 * TILE

function periodOf(index: number): number {
  const spec = CARGO[index]
  if (spec.look === 'ship') throw new Error('a ship has no period')
  return cargoPeriodF(spec.path)
}

describe('a cargo path', () => {
  const path: CargoPath = { axis: 'x', tiles: -2, speed: 0.5, holdF: 10 }

  it('waits, goes, waits and comes back, and repeats for ever', () => {
    expect(cargoPeriodF(path)).toBe(148)
    expect(cargoOffset(path, 0)).toBeCloseTo(0)
    expect(cargoOffset(path, 10)).toBeCloseTo(0)
    expect(cargoOffset(path, 11)).toBe(-0.5)
    expect(cargoOffset(path, 74)).toBe(-32)
    expect(cargoOffset(path, 84)).toBe(-32)
    expect(cargoOffset(path, 85)).toBe(-31.5)
    for (let f = 0; f < 148; f++) expect(cargoOffset(path, f + 148 * 7)).toBe(cargoOffset(path, f))
  })

  it('refuses a speed that would drift off the exact lattice or miss the end of the path', () => {
    const spec = (speed: number): CargoSpec => ({ look: 'pallet', col: 0, row: 0, cols: 2, rows: 1, path: { ...path, speed } })
    expect(() => createCargoField([spec(0.3)])).toThrow(/multiple/)
    expect(() => createCargoField([spec(0.75)])).toThrow(/whole number/)
  })
})

describe('Pip on moving cargo', () => {
  it('rides the shuttle: he moves exactly with it through a whole there-and-back, stops included', () => {
    const sim = yard()
    board(sim, SHUTTLE)
    const c = sim.cargo.cargo[SHUTTLE]
    const offset = sim.player.x - c.x
    const seen = new Set<number>()
    for (let f = 0; f < periodOf(SHUTTLE); f++) {
      step(sim)
      expect(sim.player.x - c.x).toBe(offset)
      expect(sim.player.y + sim.player.h).toBe(c.y)
      seen.add(c.x - c.prevX)
    }
    expect([...seen].sort()).toEqual([-1, 0, 1])
  })

  it('rides the lift up and down exactly, and walks off it onto the quay', () => {
    const sim = yard({ x: 27 * TILE, y: DOCK_Y - 14 })
    until(sim, () => sim.player.grounded)
    // Wait for the pallet to be level with the dock.
    const c = sim.cargo.cargo[LIFT]
    until(sim, () => c.y === DOCK_Y && c.prevY !== DOCK_Y)
    board(sim, LIFT)
    const heights = new Set<number>()
    for (let f = 0; f < periodOf(LIFT); f++) {
      step(sim)
      expect(sim.player.y + sim.player.h).toBe(c.y)
      heights.add(c.y)
    }
    expect(Math.min(...heights)).toBe(6 * TILE)
    until(sim, () => c.y === 6 * TILE)
    until(sim, () => sim.player.x > CARGO_YARD.quay[0] * TILE, () => ({ right: true }), 60)
    expect(sim.player.y + sim.player.h).toBe(6 * TILE)
    expect(sim.deaths).toBe(0)
  })

  it('is a one-way top: a jump passes up through it and lands on it', () => {
    const room = ['S....F', '......', '......', '......', '......', '######'].map((r) => r.replace('S', '.'))
    room[4] = '.S....'
    const pallet: CargoSpec = { look: 'pallet', col: 0, row: 2, cols: 4, rows: 1, path: { axis: 'x', tiles: 1, speed: 0.5, holdF: 40 } }
    const sim = createSim(parseLevel(room), undefined, { cargo: [pallet] })
    until(sim, () => sim.player.grounded)
    step(sim, { jump: true, jumpPressed: true })
    until(sim, () => sim.cargoRiding === 0, () => ({ jump: true }), 80)
    expect(sim.player.y + sim.player.h).toBe(2 * TILE)
  })

  it('keeps the cargo’s motion through a jump, and his own speed on top of it', () => {
    // Standing still and jumping: over the ground he leaves at the shuttle's speed.
    const still = yard()
    board(still, SHUTTLE)
    const c = still.cargo.cargo[SHUTTLE]
    until(still, () => c.x - c.prevX === 1)
    let x = still.player.x
    step(still, { jump: true, jumpPressed: true })
    expect(still.player.grounded).toBe(false)
    expect(still.player.x - x).toBe(1)
    expect(still.player.vx).toBe(1)
    // And he comes down on it again without steering.
    until(still, () => still.player.grounded, () => ({}), 80)
    expect(still.cargoRiding).toBe(SHUTTLE)

    // Walking along the deck and jumping: no frame changes his ground speed by more than his own push.
    const walking = yard()
    board(walking, SHUTTLE)
    const deck = walking.cargo.cargo[SHUTTLE]
    until(walking, () => deck.x - deck.prevX === 1)
    let before = 1
    for (let f = 0; f < 24; f++) {
      x = walking.player.x
      step(walking, { right: true, jump: f >= 10, jumpPressed: f === 10 })
      const speed = walking.player.x - x
      expect(Math.abs(speed - before), `frame ${f}`).toBeLessThanOrEqual(0.1)
      before = speed
    }
    expect(walking.cargoRiding).toBe(-1)
  })

  it('lands on moving cargo at the speed he came with: the deck’s motion is not added on top', () => {
    const sim = yard()
    const c = sim.cargo.cargo[SHUTTLE]
    until(sim, () => sim.frames === 20)
    let x = sim.player.x
    let before = 0
    let landed = -1
    for (let f = 0; landed < 0 || f < landed + 12; f++) {
      const jumpPressed = landed < 0 && sim.player.grounded && sim.player.x > 140
      x = sim.player.x
      step(sim, { right: true, jumpPressed })
      const speed = sim.player.x - x
      if (landed < 0 && sim.cargoRiding === SHUTTLE) landed = f
      expect(Math.abs(speed - before), `frame ${f}`).toBeLessThanOrEqual(0.1)
      before = speed
      expect(sim.deaths).toBe(0)
      expect(f).toBeLessThan(300)
    }
    expect(c.x - c.prevX).toBe(1)
  })

  it('is set down by a wall or a ceiling, never crushed', () => {
    // A pallet that carries him into a wall slides on under him; one that lifts him into a ceiling
    // passes up through him.
    const room = ['#.....F', '####..#', '#.....#', '#..#..#', '#S.#..#', '#######']
    const across: CargoSpec = { look: 'pallet', col: 1, row: 4, cols: 2, rows: 1, path: { axis: 'x', tiles: 3, speed: 1, holdF: 20 } }
    const up: CargoSpec = { look: 'pallet', col: 1, row: 4, cols: 2, rows: 1, path: { axis: 'y', tiles: -4, speed: 1, holdF: 20 } }
    for (const spec of [across, up]) {
      const sim = createSim(parseLevel(room), undefined, { cargo: [spec] })
      let rode = 0
      let setDown = 0
      for (let f = 0; f < 600; f++) {
        const riding = sim.cargoRiding === 0
        const jumpPressed = !riding && sim.player.grounded
        step(sim, { jump: jumpPressed, jumpPressed })
        if (riding) rode += 1
        expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, sim.map)).toBe(false)
        if (riding && !jumpPressed && sim.cargoRiding < 0) setDown += 1
      }
      expect(rode).toBeGreaterThan(20)
      expect(setDown).toBeGreaterThan(0)
      expect(sim.deaths).toBe(0)
      // Still free to move: a jump leaves the ground.
      until(sim, () => sim.player.grounded)
      const y = sim.player.y
      step(sim, { jump: true, jumpPressed: true })
      expect(sim.player.y).toBeLessThan(y)
    }
  })
})

describe('an Echo and moving cargo', () => {
  /** Sprint off the third dock and place an Echo under the hoist's path; Pip rides it with no key held. */
  function rideUnder(sim: SimState): void {
    until(sim, () => sim.player.x >= 53.5 * TILE, () => ({ right: true, sprint: true }))
    step(sim, { right: true, sprint: true, jump: true, jumpPressed: true })
    for (let f = 0; f < 6; f++) step(sim, { right: true, sprint: true })
    step(sim, { right: true, sprint: true, echoPressed: true })
    until(sim, () => sim.player.onPlatform, () => ({}), 60)
  }

  it('carries Pip under the hoisted container at an unchanged speed', () => {
    const sim = yard({ x: 42.5 * TILE, y: DOCK_Y - 14 })
    rideUnder(sim)
    const echo = sim.field.echoes[0]
    const c = sim.cargo.cargo[HOIST]
    const speed = echo.vx
    expect(speed).toBeGreaterThan(2)
    let under = 0
    until(sim, () => echo.x > c.x + c.w, () => {
      if (echo.x < c.x + c.w && echo.x + echo.w > c.x) under += 1
      expect(sim.player.y).toBeGreaterThan(c.y + c.h)
      expect(sim.player.onPlatform).toBe(true)
      return {}
    }, 200)
    expect(under).toBeGreaterThan(10)
    expect(echo.vx).toBe(speed)
    expect(sim.deaths).toBe(0)
  })

  it('hands him over on the level: he walks from the Echo onto the deck with no jump in speed or place', () => {
    const room = [...Array.from({ length: 11 }, () => '.'.repeat(60)), 'S' + '.'.repeat(58) + 'F', '#'.repeat(60)]
    const ride = (cargo: readonly CargoSpec[]): SimState => {
      const sim = createSim(parseLevel(room), undefined, { momentumEcho: true, cargo })
      until(sim, () => sim.player.vx === SPRINT_MAX, () => ({ right: true, sprint: true }))
      step(sim, { right: true, sprint: true, jump: true, jumpPressed: true })
      for (let f = 0; f < 15; f++) step(sim, { right: true, sprint: true })
      step(sim, { right: true, sprint: true, echoPressed: true })
      until(sim, () => sim.player.onPlatform, () => ({}), 40)
      until(sim, () => sim.player.vx === 0, () => ({}), 5)
      return sim
    }
    // The Echo's height is the same every run, so a deck can be declared exactly level with it.
    const level = ride([]).field.echoes[0].y / TILE
    const deck: CargoSpec = { look: 'container', col: 20, row: level, cols: 12, rows: 1, path: { axis: 'x', tiles: 20, speed: 1, holdF: 0 } }
    const sim = ride([deck])
    const echo = sim.field.echoes[0]
    let x = sim.player.x
    let before = echo.vx ?? 0
    let handedOver = -1
    for (let f = 0; f < 140; f++) {
      step(sim)
      const speed = sim.player.x - x
      x = sim.player.x
      if (handedOver < 0 && sim.cargoRiding === 0) handedOver = f
      expect(sim.player.y + sim.player.h).toBe(echo.y)
      // The deck's grip is the only thing that may slow him, down to the deck's own speed.
      expect(before - speed, `frame ${f}`).toBeLessThanOrEqual(1.5)
      expect(speed).toBeLessThanOrEqual(before)
      before = speed
      if (handedOver >= 0 && f > handedOver + 10) {
        expect(speed).toBe(sim.cargo.cargo[0].x - sim.cargo.cargo[0].prevX)
        break
      }
    }
    expect(handedOver).toBeGreaterThan(0)
  })
})

describe('a Crate-Crab on moving cargo', () => {
  /** Follow the crab on `deck` for `frames`; it must never leave the deck. Returns its spots along it. */
  function follow(sim: SimState, deck: number, frames: number): number[] {
    const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab')!
    const c = sim.cargo.cargo[deck]
    const spots: number[] = []
    for (let f = 0; f < frames; f++) {
      step(sim)
      expect(sim.enemies.enemies, `frame ${f}`).toContain(crab)
      expect(crab.y + crab.h, `frame ${f}`).toBe(c.y)
      expect(crab.x, `frame ${f}`).toBeGreaterThanOrEqual(c.x - 1)
      expect(crab.x + crab.w, `frame ${f}`).toBeLessThanOrEqual(c.x + c.w + 1)
      spots.push(crab.x - c.x)
    }
    return spots
  }

  it('patrols the whole deck of the room’s container for five of its cycles and stays on it', () => {
    const sim = yard()
    const spots = follow(sim, CRAB_DECK, 5 * periodOf(CRAB_DECK))
    const deck = sim.cargo.cargo[CRAB_DECK].w
    expect(Math.min(...spots)).toBeLessThanOrEqual(1)
    expect(Math.max(...spots)).toBeGreaterThanOrEqual(deck - 20 - 1)
    // Its pace along the deck is its own, whatever the deck does.
    const paces = new Set(spots.slice(1).map((x, i) => Math.abs(x - spots[i])))
    expect(Math.max(...paces)).toBe(0.5)
  })

  it('rides a lift up and down the same way', () => {
    const room = ['........', '........', '..c.....', '........', '........', 'S......F', '########']
    const lift: CargoSpec = { look: 'pallet', col: 1, row: 3, cols: 4, rows: 1, path: { axis: 'y', tiles: 2, speed: 1, holdF: 20 } }
    const sim = createSim(parseLevel(room), undefined, { cargo: [lift] })
    follow(sim, 0, 5 * 104)
  })
})

describe('the solver’s view of cargo', () => {
  it('copies it: stepping a clone leaves the original where it was', () => {
    const sim = yard()
    board(sim, SHUTTLE)
    until(sim, () => sim.cargo.cargo[SHUTTLE].x > 170)
    const x = sim.cargo.cargo[SHUTTLE].x
    const copy = cloneSim(sim)
    for (let f = 0; f < 30; f++) step(copy)
    expect(sim.cargo.cargo[SHUTTLE].x).toBe(x)
    expect(copy.cargo.cargo[SHUTTLE].x).toBe(x + 30)
    // The two are the same run: stepped the same way, the original arrives in the same state.
    for (let f = 0; f < 30; f++) step(sim)
    expect(stateKey(sim)).toBe(stateKey(copy))
  })

  it('keys where the cargo is and whether Pip rides it, and encodes every frame of a ride', () => {
    const sim = yard()
    until(sim, () => sim.player.grounded)
    const before = stateKey(sim)
    step(sim)
    // Pip stands still on the dock; only the cargo's clock moved.
    expect(stateKey(sim)).not.toBe(before)
    board(sim, SHUTTLE)
    const riding = stateKey(sim)
    const other = cloneSim(sim)
    other.cargoRiding = -1
    expect(stateKey(other)).not.toBe(riding)
    for (let f = 0; f < 400; f++) {
      step(sim, { right: f % 40 < 20, left: f % 40 >= 20, jump: f % 90 < 20, jumpPressed: f % 90 === 0 })
      expect(() => stateKey(sim)).not.toThrow()
    }
  })
})
