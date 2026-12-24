import { describe, expect, it } from 'vitest'
import { profileRules } from '../levels/level-rules.ts'
import { CARGO, CARGO_YARD, LEVEL_META, LEVEL_ROWS } from '../levels/test/test-cargo.level.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel, WATER, WIND_RIGHT } from '../physics/tilemap.ts'
import { cloneSim, replay, solve, stateKey } from '../toolkit/reachability.ts'
import { cargoGives, cargoOffset, cargoPeriodF, createCargoField, isCalledCargo, MARK_LIT_F, sendShip, stepCargo, type CargoPath, type CargoSpec, type HungCargo } from './cargo.ts'
import { createEnemy } from './enemies.ts'
import { WIND_ECHO_DRIFT_PX_F, WIND_PIP_PX_F } from './forces.ts'
import { createPlayer } from '../physics/player.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'
import { CARGO as CARGO_ROOM } from '../levels/test/test-cargo.level.ts'
import { CARGO as RIDING_ROOM } from '../levels/test/test-riding.level.ts'
import { CARGO as RISING_ROOM } from '../levels/test/test-rising.level.ts'
import { CARGO as MOMENT_ROOM } from '../levels/test/test-2-2.level.ts'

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

/** Walk to `x` and stand there. */
function walkToX(sim: SimState, x: number, limit = 900): void {
  for (let f = 0; f < limit; f++) {
    const p = sim.player
    if (Math.abs(p.x - x) <= 2 && p.vx === 0 && p.grounded) return
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / 0.125
    step(sim, { right: ahead > 1.5, left: ahead < -1.5 })
  }
  throw new Error(`never came to ${x}: x=${sim.player.x}`)
}

function yard(at?: { x: number; y: number }): SimState {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, profileRules(LEVEL_META))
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
    const room = ['........', '........', '..x.....', '........', '........', 'S......F', '########']
    const lift: CargoSpec = { look: 'pallet', col: 1, row: 3, cols: 4, rows: 1, path: { axis: 'y', tiles: 2, speed: 1, holdF: 20 } }
    const sim = createSim(parseLevel(room), undefined, { cargo: [lift] })
    follow(sim, 0, 5 * 104)
  })
})

/** A wide floor under open sky, `S` left and `F` right, for cargo declared by the test. */
function plain(cols = 60, rows = 13): string[] {
  return [...Array.from({ length: rows - 2 }, () => '.'.repeat(cols)), 'S' + '.'.repeat(cols - 2) + 'F', '#'.repeat(cols)]
}

function simOn(rows: readonly string[], cargo: readonly CargoSpec[], at?: { x: number; y: number }, rules = {}): SimState {
  const sim = createSim(parseLevel(rows), undefined, { ...rules, cargo })
  if (at !== undefined) {
    sim.player.x = at.x
    sim.player.y = at.y - sim.player.h
  }
  return sim
}

const deckOf = (col: number, row: number, cols: number, path: CargoPath): CargoSpec => ({ look: 'pallet', col, row, cols, rows: 1, path })
const still: CargoPath = { axis: 'x', tiles: 1, speed: 0.25, holdF: 5000 }

describe('where decks, tiles, Echoes and other decks meet', () => {
  it('a deck that rises past his feet lifts him, and he rides it', () => {
    // Standing on a slow lift, he falls slower than a fast one rises past him.
    const sim = simOn(plain(), [deckOf(2, 9, 4, { axis: 'y', tiles: -5, speed: 4, holdF: 20 })], { x: 48, y: 9 * TILE - 30 })
    // Let him fall just in time to meet it.
    until(sim, () => sim.cargoRiding === 0, () => ({}), 40)
    const c = sim.cargo.cargo[0]
    until(sim, () => c.y !== c.prevY)
    // A small hop, so the deck overtakes him in the air.
    step(sim, { jump: true, jumpPressed: true })
    until(sim, () => sim.player.grounded, () => ({}), 30)
    expect(sim.cargoRiding).toBe(0)
    expect(sim.player.y + sim.player.h).toBe(c.y)
    expect(c.y).toBeLessThan(9 * TILE)
  })

  it('a deck that rises past him under a ceiling leaves him below it, not in it', () => {
    const rows = plain()
    // The ceiling's underside is 18 px above the deck's rest, so there is room for him but not for a lift.
    rows[8] = '.'.repeat(4) + '#'.repeat(6) + '.'.repeat(50)
    const deck = deckOf(4, 10.25, 5, { axis: 'y', tiles: -4, speed: 4, holdF: 30 })
    for (let hopAt = 10; hopAt < 34; hopAt++) {
      for (const hold of [1, 4]) {
        const sim = simOn(rows, [deck], { x: 90, y: 10.25 * TILE })
        for (let f = 0; f < 60; f++) {
          step(sim, { jump: f >= hopAt && f < hopAt + hold, jumpPressed: f === hopAt })
          const body = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
          expect(overlapsSolid(body, sim.map), `hop at ${hopAt}, frame ${f}`).toBe(false)
        }
      }
    }
  })

  for (const size of ['small', 'super'] as const) {
    it(`${size}: a rising deck never lifts a falling Pip into a ceiling, at any frame and height it meets him`, () => {
      // The lift is a pixel or two, so his head starts that close under the roof, on every frame of a rise.
      const rows = plain()
      rows[4] = '.'.repeat(2) + '#'.repeat(10) + '.'.repeat(48)
      const under = 5 * TILE
      let caught = 0
      const stuck: string[] = []
      for (const speed of [0.5, 1, 2, 4]) {
        const deck = deckOf(4, 9, 5, { axis: 'y', tiles: -4, speed, holdF: 2 })
        const lift = simOn(rows, [deck], { x: 40 * TILE, y: 11 * TILE })
        for (let start = 0; start < (4 * TILE) / speed + 4; start++) {
          step(lift)
          for (let gap = 0; gap <= 1.5; gap += 0.5) {
            const sim = cloneSim(lift)
            const p = sim.player
            sim.power = size
            p.h = size === 'super' ? SUPER_H : p.h
            p.x = 5 * TILE
            p.y = under + gap
            p.vy = 0
            p.grounded = false
            for (let f = 0; f < 4; f++) {
              step(sim)
              if (sim.cargoRiding !== -1) caught += 1
              if (overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map)) stuck.push(`speed ${speed}, frame ${start}, ${gap} px under the roof, step ${f}`)
            }
          }
        }
      }
      expect(stuck).toEqual([])
      expect(caught, 'the deck did catch him in some of these').toBeGreaterThan(0)
    })
  }

  it('landing without steering on a fast deck, he moves exactly with it from the first frame', () => {
    const sim = simOn(plain(), [deckOf(2, 8, 20, { axis: 'x', tiles: 20, speed: 2, holdF: 0 })], { x: 160, y: 60 })
    until(sim, () => sim.cargoRiding === 0, () => ({}), 60)
    const c = sim.cargo.cargo[0]
    expect(c.x - c.prevX).toBe(2)
    expect(sim.player.vx).toBe(0)
    const offset = sim.player.x - c.x
    for (let f = 0; f < 20; f++) {
      step(sim)
      expect(sim.player.x - c.x).toBe(offset)
    }
  })

  it('where two decks meet on one level he stays with the one he rides', () => {
    // He stands on the second one declared; the first passes level through it the other way.
    const decks = [
      deckOf(20, 8, 10, { axis: 'x', tiles: -18, speed: 1, holdF: 0 }),
      deckOf(2, 8, 10, { axis: 'x', tiles: 18, speed: 1, holdF: 0 }),
    ]
    const sim = simOn(plain(), decks, { x: 90, y: 8 * TILE - 2 })
    until(sim, () => sim.cargoRiding === 1)
    const mine = sim.cargo.cargo[1]
    const offset = sim.player.x - mine.x
    for (let f = 0; f < 200; f++) {
      step(sim)
      expect(sim.cargoRiding).toBe(1)
      expect(sim.player.x - mine.x).toBe(offset)
    }
  })

  it('a lift going down sets him on another deck in its way', () => {
    const lift = deckOf(5, 3, 3, { axis: 'y', tiles: 6, speed: 1, holdF: 20 })
    const other = deckOf(4, 6, 5, still)
    for (const cargo of [[lift, other], [other, lift]]) {
      const sim = simOn(plain(), cargo, { x: 96, y: 3 * TILE })
      until(sim, () => sim.cargoRiding === cargo.indexOf(lift))
      for (let f = 0; f < 100; f++) step(sim)
      expect(sim.cargoRiding).toBe(cargo.indexOf(other))
      expect(sim.player.y + sim.player.h).toBe(6 * TILE)
    }
  })

  it('a lift going down sets him on an Echo in its way', () => {
    const sim = simOn(plain(), [deckOf(5, 7, 3, { axis: 'y', tiles: 4, speed: 1, holdF: 150 })], { x: 96, y: 12 * TILE })
    until(sim, () => sim.player.grounded)
    // Straight up from the floor, an Echo under the lift, and off it up through the deck.
    for (let t = 0; t <= 14; t++) step(sim, { jump: t < 14, jumpPressed: t === 0, echoPressed: t === 14 })
    const echo = sim.field.echoes[0]
    until(sim, () => sim.player.onPlatform, () => ({}), 40)
    step(sim, { jump: true, jumpPressed: true })
    until(sim, () => sim.cargoRiding === 0, () => ({ jump: sim.player.vy < 0 }), 60)
    expect(echo.y).toBeGreaterThan(sim.cargo.cargo[0].y)
    until(sim, () => sim.cargoRiding < 0, () => ({}), 200)
    expect(sim.cargo.cargo[0].y).toBeGreaterThan(echo.y)
    expect(sim.player.y + sim.player.h).toBe(echo.y)
    for (let f = 0; f < 10; f++) step(sim)
    expect(sim.player.y + sim.player.h).toBe(echo.y)
  })

  it('a lift going up stops him under a solid container instead of pushing him into it', () => {
    const lift = deckOf(5, 9, 3, { axis: 'y', tiles: -5, speed: 1, holdF: 20 })
    const lid: CargoSpec = { look: 'container', col: 5, row: 4, cols: 3, rows: 2, solid: true, path: { axis: 'y', tiles: -1, speed: 0.25, holdF: 5000 } }
    const sim = simOn(plain(), [lift, lid], { x: 96, y: 9 * TILE })
    until(sim, () => sim.cargoRiding === 0)
    let highest = Infinity
    for (let f = 0; f < 90; f++) {
      step(sim)
      highest = Math.min(highest, sim.player.y)
    }
    expect(highest).toBe(6 * TILE)
  })

  it('the side of a solid deck that starts to rise stops him at its edge', () => {
    // Level with the dock until it lifts; he runs at it just as it goes.
    const rows = plain()
    const lift: CargoSpec = { look: 'container', col: 10, row: 9, cols: 4, rows: 3, solid: true, path: { axis: 'y', tiles: -6, speed: 4, holdF: 60 } }
    rows[9] = '#'.repeat(10) + '.'.repeat(50)
    let blocked = 0
    for (let start = 0; start < 60; start++) {
      const sim = simOn(rows, [lift], { x: 100, y: 9 * TILE })
      const c = sim.cargo.cargo[0]
      for (let f = 0; f < 75; f++) {
        step(sim, { right: f >= start })
        const p = sim.player
        const inside = p.x + PLAYER_W > c.x && p.x < c.x + c.w && p.y + p.h > c.y && p.y < c.y + c.h
        expect(inside, `start ${start}, frame ${f}`).toBe(false)
      }
      if (sim.player.x + PLAYER_W === c.x) blocked += 1
    }
    expect(blocked).toBeGreaterThan(5)
  })

  it('two Echoes level under his feet carry him once', () => {
    // Two Echoes placed from a deck, which refills the charge; they run on past its end, he follows.
    const sim = simOn(plain(), [deckOf(4, 9, 8, { axis: 'x', tiles: 4, speed: 1, holdF: 100 })], { x: 150, y: 9 * TILE }, { momentumEcho: true })
    const c = sim.cargo.cargo[0]
    until(sim, () => c.x - c.prevX === 1)
    step(sim, { echoPressed: true })
    step(sim)
    step(sim, { echoPressed: true })
    expect(sim.field.echoes.map((e) => e.vx)).toEqual([1, 1])
    until(sim, () => sim.cargoRiding < 0 && sim.player.onPlatform, () => ({ right: sim.field.echoes[0].x > c.x + c.w - 20 }))
    until(sim, () => sim.player.vx === 0)
    const echo = sim.field.echoes[0]
    const offset = sim.player.x - echo.x
    for (let f = 0; f < 20; f++) {
      step(sim)
      expect(sim.player.x - echo.x).toBe(offset)
    }
  })

  it('a deck refills the Echo only while fewer than two are alive', () => {
    const sim = simOn(plain(), [deckOf(2, 9, 30, still)], { x: 160, y: 9 * TILE }, { momentumEcho: true })
    until(sim, () => sim.cargoRiding === 0)
    let most = 0
    for (let f = 0; f < 230; f++) {
      step(sim, { echoPressed: f % 2 === 0 })
      most = Math.max(most, sim.field.echoes.length)
    }
    expect(most).toBe(2)
    expect(sim.field.airCharges).toBe(0)
    // Once they have run out he has a charge again.
    until(sim, () => sim.field.echoes.length === 0)
    step(sim)
    expect(sim.field.airCharges).toBe(1)
  })

  it('a warp away from a deck leaves the deck’s ride behind', () => {
    // The Echo hangs far left; the deck he stands on goes on rising after he has gone.
    const sim = simOn(plain(), [deckOf(12, 10, 8, { axis: 'y', tiles: -4, speed: 1, holdF: 90 })], { x: 100, y: 11 * TILE }, { warp: true })
    until(sim, () => sim.player.grounded)
    for (let t = 0; t <= 14; t++) step(sim, { jump: true, jumpPressed: t === 0, echoPressed: t === 14 })
    const echo = sim.field.echoes[0]
    until(sim, () => sim.cargoRiding === 0, () => {
      const jumpPressed = sim.player.x > 160 && sim.player.grounded
      return { right: sim.player.x < 220, jump: jumpPressed || sim.player.vy < 0, jumpPressed }
    })
    const c = sim.cargo.cargo[0]
    until(sim, () => c.y < c.prevY)
    for (let held = 1; held <= 11; held++) step(sim, { echoHeldF: held })
    expect(sim.cargoRiding).toBe(0)
    step(sim, { echoHeldF: 12 })
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.cargoRiding).toBe(-1)
    expect(Math.abs(sim.player.x - (echo.x + 10))).toBeLessThanOrEqual(0.5)
    // Only his own first frame of falling, none of the deck's motion.
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y + 0.375, 5)
  })
})

describe('decks and world 4’s forces', () => {
  /** The plain map with a block of one force's tiles. */
  function withForce(tile: string, [fromCol, toCol]: readonly [number, number], [fromRow, toRow]: readonly [number, number]): string[] {
    return plain().map((row, y) =>
      y < fromRow || y > toRow ? row : row.slice(0, fromCol) + tile.repeat(toCol - fromCol + 1) + row.slice(toCol + 1),
    )
  }

  it('wind pushes a rider along his deck, on top of the deck’s own motion, and off its end', () => {
    const rows = withForce(WIND_RIGHT, [1, 58], [5, 8])
    const sim = simOn(rows, [deckOf(4, 9, 8, { axis: 'x', tiles: 30, speed: 1, holdF: 0 })], { x: 100, y: 9 * TILE })
    until(sim, () => sim.cargoRiding === 0)
    const c = sim.cargo.cargo[0]
    for (let f = 0; f < 40; f++) {
      const offset = sim.player.x - c.x
      step(sim)
      expect(sim.player.x - c.x).toBe(offset + WIND_PIP_PX_F)
      expect(sim.player.y + sim.player.h).toBe(c.y)
    }
    until(sim, () => sim.cargoRiding < 0)
    expect(sim.player.x).toBeGreaterThanOrEqual(c.x + c.w)
    // He leaves with the deck's speed, like a rider who steps off.
    expect(sim.player.vx).toBe(1)
  })

  it('water lifts a rider off a deck that goes under, instead of the deck holding him down', () => {
    const rows = withForce(WATER, [1, 58], [8, 11])
    const sim = simOn(rows, [deckOf(4, 7, 8, { axis: 'y', tiles: 3, speed: 1, holdF: 20 })], { x: 100, y: 7 * TILE })
    until(sim, () => sim.cargoRiding === 0)
    const c = sim.cargo.cargo[0]
    until(sim, () => c.y === 10 * TILE)
    expect(sim.cargoRiding).toBe(-1)
    expect(sim.player.y + sim.player.h).toBeLessThan(c.y)
    expect(sim.deaths).toBe(0)
  })

  it('wind blows an Echo against a solid container’s side, and not out of one that came down over it', () => {
    const rows = withForce(WIND_RIGHT, [1, 58], [2, 9])
    const box = (row: number, path: CargoPath): CargoSpec => ({ look: 'container', col: 14, row, cols: 3, rows: 5, solid: true, path })
    const offEcho = (sim: SimState, echo: { x: number; y: number; w: number }): boolean =>
      !(
        sim.player.grounded &&
        sim.player.onPlatform &&
        Math.abs(sim.player.y + sim.player.h - echo.y) <= 1e-6 &&
        sim.player.x + PLAYER_W > echo.x &&
        sim.player.x < echo.x + echo.w
      )
    const place = (sim: SimState): SimState['field']['echoes'][number] => {
      until(sim, () => sim.player.grounded)
      for (let t = 0; t <= 14; t++) step(sim, { jump: true, jumpPressed: t === 0, echoPressed: t === 14 })
      const echo = sim.field.echoes[0]
      // Land on the Echo, then walk off it, so the wind is measured on the Echo alone.
      for (let f = 0; f < 120 && !sim.player.grounded; f++) step(sim)
      expect(offEcho(sim, echo), 'Pip is on the Echo').toBe(false)
      for (let f = 0; f < 120 && !offEcho(sim, echo); f++) step(sim, { right: true })
      for (let f = 0; f < 120 && !sim.player.grounded; f++) step(sim)
      expect(offEcho(sim, echo), 'Pip is off the Echo').toBe(true)
      return echo
    }
    const beside = simOn(rows, [box(7, { axis: 'y', tiles: -1, speed: 0.25, holdF: 5000 })], { x: 160, y: 12 * TILE })
    const stopped = place(beside)
    for (let f = 0; f < 200; f++) {
      step(beside)
      expect(offEcho(beside, stopped), `frame ${f}`).toBe(true)
    }
    expect(stopped.x + stopped.w).toBe(14 * TILE)

    // The container drops onto the Echo as it hangs there: the wind carries it on through, a step at a time.
    const under = simOn(rows, [box(1, { axis: 'y', tiles: 6, speed: 4, holdF: 60 })], { x: 212, y: 12 * TILE })
    const covered = place(under)
    const c = under.cargo.cargo[0]
    let inside = 0
    for (let f = 0; f < 100; f++) {
      const x = covered.x
      step(under)
      expect(offEcho(under, covered), `frame ${f}`).toBe(true)
      expect(covered.x - x).toBe(WIND_ECHO_DRIFT_PX_F)
      if (covered.x + covered.w > c.x && covered.y > c.y && covered.y < c.y + c.h) inside += 1
    }
    expect(inside).toBeGreaterThan(20)
  })
})

describe('a Crate-Crab’s home', () => {
  const crabIn = (sim: SimState): SimState['enemies']['enemies'][number] => sim.enemies.enemies.find((e) => e.kind === 'crate-crab')!
  function withCrab(col: number, row: number, rows: string[]): string[] {
    rows[row] = rows[row].slice(0, col) + 'x' + rows[row].slice(col + 1)
    return rows
  }
  /** Two docks with a gap in cols 14-45, their tops at row 11. */
  function docks(): string[] {
    const rows = plain(60, 12)
    rows[11] = '#'.repeat(14) + '.'.repeat(32) + '#'.repeat(14)
    return rows
  }
  const ship: CargoSpec = { look: 'ship', col: 16, row: 11, cols: 8, rows: 2, voyage: { tiles: 20, speed: 2.375, markCol: 10 } }

  it.each([
    ['level with the docks it calls at', 14, [deckOf(14, 11, 8, { axis: 'x', tiles: 24, speed: 0.5, holdF: 60 })]],
    [
      'level with another deck it meets',
      16,
      [deckOf(16, 11, 8, { axis: 'x', tiles: 4, speed: 0.5, holdF: 60 }), deckOf(26, 11, 8, { axis: 'x', tiles: -2, speed: 0.5, holdF: 60 })],
    ],
  ] as const)('is the deck it starts on: %s', (_name, deckCol, cargo) => {
    const sim = simOn(withCrab(deckCol + 3, 10, docks()), cargo)
    const crab = crabIn(sim)
    const c = sim.cargo.cargo[0]
    for (let f = 0; f < 3000; f++) {
      step(sim)
      expect(crab.x, `frame ${f}`).toBeGreaterThanOrEqual(c.x - 1)
      expect(crab.x + crab.w, `frame ${f}`).toBeLessThanOrEqual(c.x + c.w + 1)
      expect(crab.y + crab.h).toBe(c.y)
    }
  })

  it('is the dock it starts on, when a deck comes level with that', () => {
    const sim = simOn(withCrab(10, 10, docks()), [deckOf(14, 11, 8, still)])
    const crab = crabIn(sim)
    for (let f = 0; f < 3000; f++) {
      step(sim)
      expect(crab.x + crab.w, `frame ${f}`).toBeLessThanOrEqual(14 * TILE + 1)
    }
  })

  it('goes back to the berth with its ship when Pip dies', () => {
    const sim = simOn(withCrab(19, 10, docks()), [ship])
    const crab = crabIn(sim)
    const c = sim.cargo.cargo[0]
    until(sim, () => c.x > 20 * TILE, () => ({ right: sim.player.x < 160 }))
    const place = crab.x - c.x
    until(sim, () => sim.deaths === 1, () => ({ right: true }))
    expect(c.x).toBe(16 * TILE)
    expect(crab.x).toBeGreaterThanOrEqual(c.x - 1)
    expect(crab.x + crab.w).toBeLessThanOrEqual(c.x + c.w + 1)
    expect(place).toBeGreaterThanOrEqual(-1)
    for (let f = 0; f < 200; f++) step(sim)
    expect(sim.enemies.enemies).toContain(crab)
    expect(crab.y + crab.h).toBe(c.y)
  })
})

describe('a death on a deck', () => {
  it('leaves the deck behind: he comes back at the respawn point and stays there', () => {
    const sim = yard()
    const { x, y } = sim.respawn
    // The room's own crab catches him on its container, while he rides it.
    const c = sim.cargo.cargo[CRAB_DECK]
    sim.player.x = c.x + 20
    sim.player.y = c.y - sim.player.h
    let rode = false
    until(sim, () => sim.deaths === 1, () => {
      rode = sim.cargoRiding === CRAB_DECK
      return {}
    })
    expect(rode).toBe(true)
    // Far enough from the respawn point's height that a ride still going on would show.
    expect(Math.abs(c.y - (y + sim.player.h))).toBeGreaterThan(10)
    for (let f = 0; f < 30; f++) {
      expect(sim.player.x, `frame ${f}`).toBe(x)
      // He may settle onto the ground below the point, and nothing else moves him.
      expect(Math.abs(sim.player.y - y), `frame ${f}`).toBeLessThan(3)
      expect(sim.cargoRiding).toBe(-1)
      step(sim)
    }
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

  it('keys the cargo’s clock even while the cargo rests, on its own period', () => {
    const sim = yard()
    until(sim, () => sim.player.grounded)
    const period = [SHUTTLE, LIFT, HOIST, CRAB_DECK].map(periodOf).reduce((a, b) => {
      let n = a
      while (n % b !== 0) n += a
      return n
    })
    const later = cloneSim(sim)
    later.frames += 1
    expect(stateKey(later)).not.toBe(stateKey(sim))
    later.frames = sim.frames + period
    expect(stateKey(later)).toBe(stateKey(sim))
  })

  it('keys a moving Echo’s speed and a crab’s home', () => {
    const sim = yard()
    until(sim, () => sim.player.vx > 1, () => ({ right: true }))
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { right: true, jump: true, echoPressed: true })
    const slower = cloneSim(sim)
    slower.field.echoes[0].vx = 1
    expect(stateKey(slower)).not.toBe(stateKey(sim))
    const crab = sim.enemies.enemies.findIndex((e) => e.kind === 'crate-crab')
    const moved = cloneSim(sim)
    expect(moved.enemies.enemies[crab].home).toBe(CRAB_DECK)
    moved.enemies.enemies[crab].home = LIFT
    expect(stateKey(moved)).not.toBe(stateKey(sim))
  })

  it('searches a level under its own rules: a gap only a shuttle crosses is reachable with it alone', () => {
    const rows = plain(40, 12)
    rows[11] = '#'.repeat(8) + '.'.repeat(24) + '#'.repeat(8)
    const cargo = [deckOf(8, 11, 4, { axis: 'x', tiles: 20, speed: 2, holdF: 30 })]
    const caps = { maxStates: 4000, maxFrames: 900 }
    const options = { rows, target: { kind: 'goal' }, echo: false, strip: true, caps } as const
    const found = solve({ ...options, rules: { cargo } })
    expect(found.verdict).toBe('reachable')
    expect(replay(parseLevel(rows), found.inputs ?? [], options.target, { cargo }).won).toBe(true)
    expect(replay(parseLevel(rows), found.inputs ?? [], options.target, {}).won).toBe(false)
    expect(solve({ ...options, rules: {} }).verdict).not.toBe('reachable')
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


describe('pieces without calls move as before', () => {
  const rooms: readonly (readonly [string, readonly CargoSpec[]])[] = [
    ['test-cargo', CARGO_ROOM],
    ['test-riding', RIDING_ROOM],
    ['test-rising', RISING_ROOM],
    ['test-2-2', MOMENT_ROOM],
  ]

  it('matches cargoOffset frame for frame across every cargo room', () => {
    const nobody = createPlayer(-9999, 0, 14)
    let checked = 0
    for (const [name, specs] of rooms) {
      for (const spec of specs) {
        if (spec.look === 'ship' || spec.calls !== undefined) continue
        const field = createCargoField([spec])
        const c = field.cargo[0]
        const period = cargoPeriodF(spec.path)
        let prevX = c.x
        let prevY = c.y
        for (let frame = 1; frame <= period * 2 + 7; frame++) {
          stepCargo(field, frame, 0, nobody)
          const off = cargoOffset(spec.path, frame)
          expect(c.x, `${name} frame ${frame}`).toBe(spec.col * TILE + (spec.path.axis === 'x' ? off : 0))
          expect(c.y, `${name} frame ${frame}`).toBe(spec.row * TILE + (spec.path.axis === 'y' ? off : 0))
          expect(c.prevX).toBe(prevX)
          expect(c.prevY).toBe(prevY)
          prevX = c.x
          prevY = c.y
          checked += 1
        }
      }
    }
    expect(checked).toBeGreaterThan(5000)
  })

  it('sails a ship out and home as before', () => {
    const ship = RIDING_ROOM.find((c) => c.look === 'ship')!
    if (ship.look !== 'ship') throw new Error('no ship')
    const field = createCargoField([ship])
    const c = field.cargo[0]
    const nobody = createPlayer(-9999, 0, 14)
    for (let frame = 1; frame <= 300; frame++) {
      stepCargo(field, frame, 9999, nobody)
      expect(c.sailed).toBe(Math.min(ship.voyage.tiles * TILE, frame * ship.voyage.speed))
      expect(c.x).toBe(ship.col * TILE + c.sailed)
    }
    for (let frame = 301; frame <= 500; frame++) {
      stepCargo(field, frame, 0, nobody)
      expect(c.sailed).toBe(Math.max(0, Math.min(ship.voyage.tiles * TILE, 300 * ship.voyage.speed) - (frame - 300) * ship.voyage.speed))
    }
  })
})

describe('a piece called by its rider', () => {
  const lift: CargoSpec = {
    look: 'pallet',
    col: 5,
    row: 12,
    cols: 4,
    rows: 1,
    path: { axis: 'y', tiles: -4, speed: 4, holdF: 0 },
    calls: { by: 'rider', returnAfterF: 30 },
  }
  const home = 12 * TILE
  const top = 8 * TILE

  it('rests until Pip stands on it, carries him to the far end and stays while he stands', () => {
    const away = simOn(plain(), [lift], { x: 30 * TILE, y: home })
    for (let f = 0; f < 120; f++) step(away)
    expect(away.cargo.cargo[0].y).toBe(home)
    expect(away.cargo.cargo[0].callState).toBe(0)

    const sim = simOn(plain(), [lift], { x: 5 * TILE + 20, y: home })
    until(sim, () => sim.cargoRiding === 0, () => ({}), 30)
    const c = sim.cargo.cargo[0]
    for (let f = 0; f < 60; f++) {
      step(sim)
      expect(sim.player.y + sim.player.h).toBe(c.y)
    }
    expect(c.y).toBe(top)
    expect(c.callState).toBe(2)
    expect(c.callFarF).toBeGreaterThan(30)
  })

  it('comes home returnAfterF frames after he leaves and waits again', () => {
    const sim = simOn(plain(), [lift], { x: 5 * TILE + 20, y: home })
    until(sim, () => sim.cargo.cargo[0].y === top && sim.cargoRiding === 0)
    const c = sim.cargo.cargo[0]
    for (let f = 0; f < 80 && c.callOffF < 0; f++) step(sim, { right: true })
    expect(c.callOffF).toBe(0)
    for (let f = 0; f < 29; f++) {
      step(sim)
      expect(c.y).toBe(top)
      expect(c.callOffF).toBe(f + 1)
    }
    step(sim)
    expect(c.callOffF).toBe(30)
    expect(c.y).toBe(top + 4)
    until(sim, () => c.y === home, () => ({}), 30)
    expect(c.callState).toBe(0)
    for (let f = 0; f < 40; f++) {
      step(sim)
      expect(c.y).toBe(home)
    }
  })

  it('turns round when he steps on again while it is returning', () => {
    const slow: CargoSpec = {
      look: 'pallet',
      col: 5,
      row: 12,
      cols: 4,
      rows: 1,
      path: { axis: 'y', tiles: -2, speed: 1, holdF: 0 },
      calls: { by: 'rider', returnAfterF: 5 },
    }
    let found = false
    for (const hold of [1, 4, 8, 12, 16, 20]) {
      const sim = simOn(plain(), [slow], { x: 5 * TILE + 20, y: home })
      until(sim, () => sim.cargo.cargo[0].y === 10 * TILE && sim.cargoRiding === 0)
      const c = sim.cargo.cargo[0]
      for (let t = 0; t < 160; t++) {
        step(sim, { jump: t < hold, jumpPressed: t === 0 })
        if (t > 8 && c.callState === 3 && sim.cargoRiding === 0) {
          // it is on its way down; keep stepping until he lands on it again
          for (let k = 0; k < 80; k++) {
            step(sim)
            if (sim.cargoRiding === 0) {
              const y = c.y
              for (let j = 0; j < 30; j++) {
                step(sim)
                if (c.callState !== 3 && c.callState !== 0) {
                  expect(c.callState).toBe(1)
                  expect(c.y).toBeLessThan(y)
                  found = true
                  break
                }
              }
              break
            }
          }
          break
        }
      }
      if (found) break
    }
    expect(found).toBe(true)
  })
})

describe('a piece called by leaving a rider-called one', () => {
  const lift: CargoSpec = {
    look: 'pallet',
    col: 5,
    row: 12,
    cols: 4,
    rows: 1,
    path: { axis: 'y', tiles: -4, speed: 4, holdF: 0 },
    calls: { by: 'rider', returnAfterF: 60 },
  }
  const makeStack = (afterF: number, farHoldF = 20, solid = false): HungCargo => ({
    look: 'container',
    col: 20,
    row: 8,
    cols: 2,
    rows: 4,
    solid,
    path: { axis: 'y', tiles: -4, speed: 4, holdF: 0, farHoldF },
    calls: { by: 'leaving', cargo: 0, afterF },
  })
  const home = 8 * TILE
  const far = 4 * TILE

  it('starts afterF frames after he leaves the lift at its far end, stays farHoldF and comes home', () => {
    const stack = makeStack(15)
    const sim = simOn(plain(), [lift, stack], { x: 5 * TILE + 20, y: 12 * TILE })
    until(sim, () => sim.cargo.cargo[0].y === 8 * TILE && sim.cargoRiding === 0)
    const c0 = sim.cargo.cargo[0]
    const c1 = sim.cargo.cargo[1]
    for (let f = 0; f < 100 && c0.callOffF < 0; f++) step(sim, { right: true })
    expect(c0.callOffF).toBe(0)
    const leftFrame = sim.frames
    let firstMove = -1
    for (let f = 0; f < 200; f++) {
      if (firstMove < 0 && c1.y !== home) firstMove = sim.frames
      if (f === 14) expect(c1.y).toBe(home)
      step(sim)
    }
    expect(firstMove - leftFrame).toBe(15)
    expect(c1.y).toBe(home)
    expect(c1.callState).toBe(0)
  })

  it('starts out for Pip on the floor behind it when it lets out, and for nobody beside those columns or without the rule', () => {
    const plainStack = makeStack(5)
    const opens = (stack: HungCargo, col: number): boolean => {
      const sim = simOn(plain(), [lift, stack], { x: col * TILE, y: 12 * TILE })
      let moved = false
      for (let f = 0; f < 60; f++) {
        step(sim)
        if (sim.cargo.cargo[1].y !== home) moved = true
      }
      return moved
    }
    const lets: HungCargo = { ...plainStack, calls: { by: 'leaving', cargo: 0, afterF: 5, letsOut: { fromCol: 23, toCol: 24 } } }
    expect([opens(lets, 23.5), opens(lets, 27), opens(lets, 17), opens(plainStack, 23.5)]).toEqual([true, false, false, false])
  })

  it('holds the far end farHoldF frames and then waits for the next call', () => {
    const stack = makeStack(5, 20)
    const sim = simOn(plain(), [lift, stack], { x: 5 * TILE + 20, y: 12 * TILE })
    until(sim, () => sim.cargo.cargo[0].y === 8 * TILE && sim.cargoRiding === 0)
    const c1 = sim.cargo.cargo[1]
    for (let f = 0; f < 100 && sim.cargo.cargo[0].callOffF < 0; f++) step(sim, { right: true })
    let farFrames = 0
    let sawFar = false
    for (let f = 0; f < 200; f++) {
      step(sim)
      if (c1.y === far) {
        farFrames += 1
        sawFar = true
      } else if (sawFar && c1.y === home) break
    }
    expect(farFrames).toBe(20)
    expect(c1.y).toBe(home)
    expect(c1.callState).toBe(0)
  })

  it('does not open for a hop that lands back before afterF', () => {
    const stack = makeStack(45)
    const sim = simOn(plain(), [lift, stack], { x: 5 * TILE + 20, y: 12 * TILE })
    until(sim, () => sim.cargo.cargo[0].y === 8 * TILE && sim.cargoRiding === 0)
    const c1 = sim.cargo.cargo[1]
    let moved = false
    for (let t = 0; t < 300; t++) {
      step(sim, { jump: t < 12, jumpPressed: t === 0 })
      if (c1.y !== home) moved = true
    }
    expect(moved).toBe(false)
  })

  it('stays up when it is called again up there, and answers a call again once home', () => {
    const stack = makeStack(10, 400)
    const sim = simOn(plain(), [lift, stack], { x: 5 * TILE + 20, y: 12 * TILE })
    until(sim, () => sim.cargo.cargo[0].y === 8 * TILE && sim.cargoRiding === 0)
    const c0 = sim.cargo.cargo[0]
    const c1 = sim.cargo.cargo[1]
    for (let f = 0; f < 100 && c0.callOffF < 0; f++) step(sim, { right: true })
    until(sim, () => c1.callState === 2, () => ({}), 80)
    const farY0 = c1.y
    expect(farY0).toBe(far)
    // Go back onto the lift while the stack is still away, and leave it again.
    until(sim, () => c0.y === 12 * TILE && c0.callState === 0, () => ({}), 200)
    walkToX(sim, 5 * TILE + 20)
    until(sim, () => c0.y === 8 * TILE && sim.cargoRiding === 0, () => ({}), 100)
    for (let f = 0; f < 100 && c0.callOffF < 0; f++) step(sim, { right: true })
    let restarted = false
    for (let f = 0; f < 80; f++) {
      step(sim)
      if (c1.y !== farY0) restarted = true
    }
    expect(c1.callState).toBe(2)
    expect(restarted).toBe(false)
    // Once it is home again, a call starts it once more.
    until(sim, () => c1.callState === 0 && c1.y === home, () => ({}), 600)
    until(sim, () => c0.y === 12 * TILE, () => ({}), 100)
    walkToX(sim, 5 * TILE + 20)
    until(sim, () => c0.y === 8 * TILE && sim.cargoRiding === 0, () => ({}), 100)
    for (let f = 0; f < 100 && c0.callOffF < 0; f++) step(sim, { right: true })
    until(sim, () => c1.y < home, () => ({}), 60)
  })
})

describe('called cargo in the simulation', () => {
  const lift: CargoSpec = {
    look: 'pallet',
    col: 5,
    row: 12,
    cols: 4,
    rows: 1,
    path: { axis: 'y', tiles: -4, speed: 4, holdF: 0 },
    calls: { by: 'rider', returnAfterF: 60 },
  }

  it('copies its state, keys it, and does not lengthen the clock period', () => {
    const clock: CargoSpec = { look: 'pallet', col: 20, row: 12, cols: 4, rows: 1, path: { axis: 'x', tiles: -2, speed: 0.5, holdF: 10 } }
    const sim = simOn(plain(), [lift, clock], { x: 40 * TILE, y: 12 * TILE })
    until(sim, () => sim.player.grounded)
    for (let f = 0; f < 3; f++) step(sim)
    const a = cloneSim(sim)
    const b = cloneSim(sim)
    b.frames += 148 // one period of the clock piece
    expect(stateKey(b)).toBe(stateKey(a))
    expect(isCalledCargo(a.cargo.cargo[0])).toBe(true)
    expect(isCalledCargo(a.cargo.cargo[1])).toBe(false)
    // A changed call state is a different state.
    const changed = cloneSim(a)
    changed.cargo.cargo[0].callState = 1
    expect(stateKey(changed)).not.toBe(stateKey(a))
    // A clone carries the call fields and steps apart from its original.
    const raised = simOn(plain(), [lift], { x: 5 * TILE + 20, y: 12 * TILE })
    until(raised, () => raised.cargo.cargo[0].y === 8 * TILE && raised.cargoRiding === 0)
    const copy = cloneSim(raised)
    expect(copy.cargo.cargo[0].callState).toBe(2)
    expect(copy.cargo.cargo[0].callFarF).toBe(raised.cargo.cargo[0].callFarF)
    for (let f = 0; f < 20; f++) step(copy, { right: true })
    expect(raised.cargo.cargo[0].callState).toBe(2)
    expect(raised.cargo.cargo[0].y).toBe(8 * TILE)
  })

  it('puts a called piece back at its start when Pip dies', () => {
    const rows = Array.from({ length: 13 }, () => '.'.repeat(30))
    rows[11] = '.S' + '.'.repeat(26) + 'F.'
    rows[12] = '#'.repeat(10) + '.'.repeat(9) + '#'.repeat(11)
    const pitLift: CargoSpec = {
      look: 'pallet',
      col: 10,
      row: 12,
      cols: 4,
      rows: 1,
      path: { axis: 'y', tiles: -4, speed: 4, holdF: 0 },
      calls: { by: 'rider', returnAfterF: 60 },
    }
    const sim = createSim(parseLevel(rows), undefined, { cargo: [pitLift] })
    const c = sim.cargo.cargo[0]
    until(sim, () => sim.player.grounded)
    walkToX(sim, 11 * TILE)
    until(sim, () => c.y === 8 * TILE && sim.cargoRiding === 0, () => ({}), 100)
    expect(c.y).toBe(8 * TILE)
    for (let f = 0; f < 300 && sim.deaths === 0; f++) step(sim, { right: true })
    expect(sim.deaths).toBe(1)
    expect([c.x, c.y, c.prevX, c.prevY]).toEqual([10 * TILE, 12 * TILE, 10 * TILE, 12 * TILE])
    expect([c.callState, c.callOffF, c.callLeftFarF, c.callFarF]).toEqual([0, -1, -1, -1])
  })

  it('lets a solid called piece come down over Pip without crushing or moving him', () => {
    const stack: HungCargo = {
      look: 'container',
      col: 20,
      row: 8,
      cols: 2,
      rows: 4,
      solid: true,
      path: { axis: 'y', tiles: -4, speed: 4, holdF: 0, farHoldF: 220 },
      calls: { by: 'leaving', cargo: 0, afterF: 10 },
    }
    const sim = simOn(plain(), [lift, stack], { x: 5 * TILE + 20, y: 12 * TILE })
    until(sim, () => sim.cargo.cargo[0].y === 8 * TILE && sim.cargoRiding === 0)
    for (let f = 0; f < 100 && sim.cargo.cargo[0].callOffF < 0; f++) step(sim, { right: true })
    const c1 = sim.cargo.cargo[1]
    until(sim, () => c1.y === 4 * TILE, () => ({}), 120)
    // Walk under the raised stack and stand there while it comes down.
    walkToX(sim, 20 * TILE + 16)
    until(sim, () => c1.y === 8 * TILE, () => ({}), 400)
    expect(sim.deaths).toBe(0)
    expect(sim.player.y + sim.player.h).toBe(12 * TILE)
    expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, sim.map)).toBe(false)
  })

  it('carries an Echo placed on a moving called deck with the deck', () => {
    const deck: CargoSpec = {
      look: 'pallet',
      col: 2,
      row: 9,
      cols: 4,
      rows: 1,
      path: { axis: 'x', tiles: 4, speed: 1, holdF: 0 },
      calls: { by: 'rider', returnAfterF: 60 },
    }
    const sim = simOn(plain(), [deck], { x: 2 * TILE + 20, y: 9 * TILE }, { momentumEcho: true })
    until(sim, () => sim.cargoRiding === 0, () => ({}), 30)
    const c = sim.cargo.cargo[0]
    until(sim, () => c.x > 2 * TILE + 2, () => ({}), 30)
    step(sim, { echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    const echo = sim.field.echoes[0]
    expect(echo.vx).toBe(c.x - c.prevX)
    const dx = echo.x - c.x
    for (let f = 0; f < 20; f++) {
      step(sim)
      expect(echo.x - c.x).toBe(dx)
    }
  })
})

describe('a ship with stretches and berths', () => {
  const voyage = { tiles: 20, speed: 1.5, markCol: 10, legs: [{ px: 208, speed: 2 }, { px: 40, speed: 0.5 }] } as const
  const ferry: CargoSpec = {
    look: 'ship', col: 12, row: 12, cols: 6, rows: 2, voyage,
    berths: [{ col: 30, speed: 4 }, { col: 60, speed: 5, voyage: { ...voyage, markCol: 55, homeSpeed: 4 } }],
  }
  const pip = createPlayer(0, 0)
  const [AHEAD, BEHIND] = [10 * TILE + 1, 10 * TILE]

  it('sails each stretch at its own speed, then at the voyage’s, and home the same way back', () => {
    const field = createCargoField([ferry])
    const c = field.cargo[0]
    const out: number[] = []
    for (let f = 1; f <= 260; f++) {
      stepCargo(field, f, AHEAD, pip)
      out.push(c.x - c.prevX)
    }
    expect(out.slice(0, 104).every((v) => v === 2)).toBe(true)
    expect(out.slice(104, 184).every((v) => v === 0.5)).toBe(true)
    expect(out.slice(184, 232).every((v) => v === 1.5)).toBe(true)
    // 72 px at 1.5 end her twenty tiles; there she lies still.
    expect(c.sailed).toBe(320)
    expect(out.slice(232).every((v) => v === 0)).toBe(true)
    const home: number[] = []
    for (let f = 1; f <= 260; f++) {
      stepCargo(field, f, BEHIND, pip)
      home.push(c.prevX - c.x)
    }
    expect(home.filter((v) => v !== 0)).toEqual(out.filter((v) => v !== 0).reverse())
    expect(c.sailed).toBe(0)
  })

  it('goes to another berth only when she is sent, and answers that berth’s mark once she is there', () => {
    const field = createCargoField([ferry])
    const c = field.cargo[0]
    for (let f = 1; f <= 50; f++) stepCargo(field, f, BEHIND, pip)
    expect([c.berth, c.x]).toEqual([0, 12 * TILE])
    sendShip(c, 1)
    let frames = 0
    while (c.passing) {
      stepCargo(field, ++frames, 99 * TILE, pip)
      expect(c.x - c.prevX).toBe(4)
    }
    expect([frames, c.x, c.sailed]).toEqual([(18 * TILE) / 4, 30 * TILE, 0])
    // No voyage from there: she lies still wherever Pip is.
    for (let f = 1; f <= 50; f++) stepCargo(field, f, 99 * TILE, pip)
    expect(c.x).toBe(30 * TILE)
    sendShip(c, 2, true)
    expect([c.x, c.prevX, c.passing]).toEqual([60 * TILE, 60 * TILE, false])
    for (let f = 1; f <= 50; f++) stepCargo(field, f, 55 * TILE + 1, pip)
    expect(c.sailed).toBe(100)
    for (let f = 1; f <= 10; f++) stepCargo(field, f, 55 * TILE, pip)
    expect(c.sailed).toBe(60)
    expect(() => sendShip(c, 3)).toThrow(/berth/)
  })

  it('slows down from the frame he has stood on her until she lies in a berth again', () => {
    const sim = simOn(plain(), [{ ...ferry, row: 8, voyage: { ...voyage, markCol: 0, boardedSpeed: 0.25 } }], { x: 16 * TILE, y: 6 * TILE })
    const c = sim.cargo.cargo[0]
    until(sim, () => sim.cargoRiding === 0)
    const at = c.x
    expect(c.boarded).toBe(false)
    step(sim)
    expect([c.boarded, c.x]).toEqual([true, at + 0.25])
    step(sim, { jump: true, jumpPressed: true })
    for (let f = 0; f < 10; f++) step(sim, { jump: true })
    expect(sim.cargoRiding).toBe(-1)
    expect(c.x).toBe(at + 12 * 0.25)
    const other = cloneSim(sim)
    other.cargo.cargo[0].boarded = false
    expect(stateKey(other)).not.toBe(stateKey(sim))
    respawnPlayer(sim)
    expect([c.boarded, c.x]).toEqual([false, 12 * TILE])
  })

  it('carries nobody on her way, and a death puts her in the berth she was going to', () => {
    const sim = simOn(plain(), [{ ...ferry, row: 8, voyage: { ...voyage, markCol: 90 } }], { x: 14 * TILE, y: 6 * TILE })
    until(sim, () => sim.cargoRiding === 0)
    const c = sim.cargo.cargo[0]
    sendShip(c, 1)
    step(sim)
    expect(sim.cargoRiding).toBe(-1)
    const before = stateKey(sim)
    const copy = cloneSim(sim)
    expect(stateKey(copy)).toBe(before)
    step(copy)
    expect(copy.cargo.cargo[0].x).toBe(c.x + 4)
    expect(stateKey(sim)).toBe(before)
    // Which berth, and whether she is still on her way, are state.
    for (const change of [{ berth: 2 }, { passing: false }]) {
      const other = cloneSim(sim)
      Object.assign(other.cargo.cargo[0], change)
      expect(stateKey(other)).not.toBe(before)
    }
    respawnPlayer(sim)
    expect([c.berth, c.passing, c.sailed, c.x, c.prevX]).toEqual([1, false, 0, 30 * TILE, 30 * TILE])
  })

  it('refuses a stretch that would not end on a whole frame, and a speed off the lattice', () => {
    expect(() => createCargoField([{ ...ferry, voyage: { ...voyage, legs: [{ px: 41, speed: 2 }] } }])).toThrow(/whole number of frames/)
    expect(() => createCargoField([{ ...ferry, berths: [{ col: 30, speed: 0.3 }] }])).toThrow(/multiple/)
    expect(() => createCargoField([{ ...ferry, berths: [{ col: 30, speed: 0 }] }])).toThrow(/positive/)
  })
})

describe('a piece called by a mark', () => {
  const load: HungCargo = {
    look: 'container', col: 30, row: 6, cols: 4, rows: 6, solid: true,
    path: { axis: 'y', tiles: -5, speed: 2, holdF: 0 },
    calls: { by: 'mark', markCol: 20, afterF: 60 },
  }
  const [PAST, BEHIND] = [20 * TILE + 1, 20 * TILE]
  const air = createPlayer(0, 0)
  const ground = { ...createPlayer(0, 0), grounded: true }

  it('starts afterF frames after he passes the mark and then stays up for as long as he likes', () => {
    const field = createCargoField([load])
    const c = field.cargo[0]
    for (let f = 1; f <= 30; f++) stepCargo(field, f, BEHIND, ground)
    let started = 0
    for (let f = 1; f <= 1000; f++) {
      stepCargo(field, f, PAST, air)
      if (started === 0 && c.y !== c.prevY) started = f
    }
    expect(started).toBe(61)
    expect([c.y, c.callState, c.callFarF]).toEqual([1 * TILE, 2, MARK_LIT_F])
  })

  it('goes on counting while he is in the air behind the mark, and comes home once he stands there', () => {
    const field = createCargoField([load])
    const c = field.cargo[0]
    stepCargo(field, 1, PAST, air)
    for (let f = 1; f <= 100; f++) stepCargo(field, f, BEHIND, air)
    expect(c.callState).toBe(2)
    for (let f = 1; f <= 10; f++) stepCargo(field, f, BEHIND, ground)
    expect([c.callState, c.y]).toEqual([3, 1 * TILE + 20])
    // Off again before it is home: it shuts first, and opens a full count after this new start.
    let shut = false
    let started = 0
    for (let f = 1; started === 0; f++) {
      stepCargo(field, f, PAST, air)
      if (c.y === 6 * TILE) shut = true
      if (c.y < c.prevY) started = f
    }
    expect([shut, started]).toEqual([true, 61])
  })

  it('is copied, keyed and put back by a death like every called piece', () => {
    const sim = simOn(plain(), [{ ...load, col: 20, calls: { by: 'mark', markCol: 6, afterF: 5 } }], { x: 10 * TILE, y: 12 * TILE })
    for (let f = 0; f < 20; f++) step(sim)
    const c = sim.cargo.cargo[0]
    expect(c.callState).toBe(1)
    const copy = cloneSim(sim)
    expect(stateKey(copy)).toBe(stateKey(sim))
    step(copy)
    expect(copy.cargo.cargo[0].y).toBe(c.y - 2)
    copy.cargo.cargo[0].y = c.y
    copy.cargo.cargo[0].callOffF = 3
    expect(stateKey(copy)).not.toBe(stateKey(sim))
    respawnPlayer(sim)
    expect([c.y, c.prevY, c.callState, c.callOffF, c.callFarF]).toEqual([6 * TILE, 6 * TILE, 0, -1, -1])
  })
})

describe('a lift gives a little under a Royal Chaser rolling over it (5-2 step 2b hint)', () => {
  it('gives while he rolls on its top and not while he stands still or is elsewhere', () => {
    const field = createCargoField([{ look: 'pallet', col: 10, row: 11, cols: 3, rows: 1, path: { axis: 'y', tiles: 6, speed: 4, holdF: 0 } }])
    const c = field.cargo[0]!
    const chaser = createEnemy('royal-chaser', 10 * TILE + 8, 11 * TILE - 36)
    chaser.chaserWay = 2
    expect(cargoGives(c, [chaser])).toBe(true)
    chaser.chaserWay = 0
    expect(cargoGives(c, [chaser])).toBe(false)
    chaser.chaserWay = 2
    chaser.x = 40 * TILE
    expect(cargoGives(c, [chaser])).toBe(false)
    expect(cargoGives(c, [])).toBe(false)
  })
})
