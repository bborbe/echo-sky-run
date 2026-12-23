// The edges of the rising Echo's catch: running in over the Echo's edge, two Echoes a fraction of a
// pixel apart, the guards the catch keeps, and the toe hanging over the Echo from solid ground.

import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import type { Box } from '../physics/collision.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { applyForcesToEcho, findForceZones, type ForceRider } from './forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** A tall open updraft column: floor at row 22, spawn and goal on it, '^' every row above. */
const UPDRAFT_MAP = parseLevel([
  '................',
  ...Array.from({ length: 20 }, () => '.^^^^^^^^^^^^^^.'),
  '.S^^^^^^^^^^^^^F',
  '################',
])

/** Ledge on the left (cols 0..5, top row 6), updraft column to its right (cols 6..14). */
const LEFT_LEDGE_MAP = parseLevel([
  '......^^^^^^^^^.',
  '......^^^^^^^^^.',
  '......^^^^^^^^^.',
  '......^^^^^^^^^.',
  '......^^^^^^^^^.',
  'FS....^^^^^^^^^.',
  '######^^^^^^^^^.',
  '######^^^^^^^^^.',
  '######^^^^^^^^^.',
  '######^^^^^^^^^.',
  '################',
])

/** Mirror: updraft column on the left (cols 0..8), ledge on the right (cols 9..15, top row 6). */
const RIGHT_LEDGE_MAP = parseLevel([
  '^^^^^^^^^.......',
  '^^^^^^^^^.......',
  '^^^^^^^^^.......',
  '^^^^^^^^^.......',
  '^^^^^^^^^.......',
  '^^^^^^^^^.S....F',
  '^^^^^^^^^#######',
  '^^^^^^^^^#######',
  '^^^^^^^^^#######',
  '^^^^^^^^^#######',
  '################',
])

const LEDGE_TOP = 6 * 16
/** The Echo's top sits half a pixel below the ledge; its first rise takes it above his feet. */
const ECHO_START_Y = LEDGE_TOP + 0.5

/** Speeds of a walking, running and sprinting Pip, 1.25 to 3 px/f. */
const SPEEDS = Array.from({ length: 15 }, (_, i) => 1.25 + i * 0.125)

/** Run one case: Pip on the ledge `d` px short of the Echo's near edge, moving at `v` px/f. */
function runIn(map: typeof LEFT_LEDGE_MAP, side: 'left' | 'right', v: number, d: number): boolean {
  const sim = createSim(map)
  const h = sim.player.h
  sim.player.y = LEDGE_TOP - h
  sim.player.vy = 0
  sim.player.grounded = false
  if (side === 'left') {
    sim.player.x = 96 - 12 - d
    sim.player.vx = v
    sim.field.echoes.push({ x: 96, y: ECHO_START_Y, prevX: 96, prevY: ECHO_START_Y, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
  } else {
    sim.player.x = 144 + d
    sim.player.vx = -v
    sim.field.echoes.push({ x: 112, y: ECHO_START_Y, prevX: 112, prevY: ECHO_START_Y, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
  }
  const echo = sim.field.echoes[0]
  for (let f = 0; f < 30; f++) {
    step(sim)
    if (sim.player.grounded && sim.player.onPlatform && Math.abs(sim.player.y + sim.player.h - echo.y) <= 1e-6) return true
    if (sim.player.grounded && !sim.player.onPlatform && sim.player.y + sim.player.h >= 10 * 16) return false
  }
  return false
}

describe('A. running in over the edge of a rising Echo', () => {
  it('is caught from both sides at every speed and start position the run reaches the Echo from', () => {
    let cases = 0
    let landed = 0
    const slips: string[] = []
    for (const side of ['left', 'right'] as const) {
      const map = side === 'left' ? LEFT_LEDGE_MAP : RIGHT_LEDGE_MAP
      for (const v of SPEEDS) {
        for (let k = 0; ; k++) {
          const d = -12 + k * 0.25
          if (d >= v - 1e-9) break
          cases += 1
          if (runIn(map, side, v, d)) landed += 1
          else slips.push(`${side} v ${v} d ${d}`)
        }
      }
    }
    expect(cases).toBeGreaterThan(1500)
    expect(landed, `landed ${landed}/${cases}; slip: ${slips.slice(0, 12).join(', ')}`).toBe(cases)
  })

  it('a Pip running away from the Echo behind him is not caught by it', () => {
    const zones = findForceZones(UPDRAFT_MAP)
    const h = 14
    const feet = 100
    const away = (echoX: number, pX: number, vx: number): ForceRider => {
      const echo = { x: echoX, y: feet + 0.5, prevX: echoX, prevY: feet + 0.5, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F }
      const ride = rider({ x: pX, y: feet - h, vx, h })
      applyForcesToEcho(echo, zones, UPDRAFT_MAP, 1, [], ride)
      expect(echo.y).toBeCloseTo(feet - 0.5, 6)
      return ride
    }
    // Echo on his left, he runs right; Echo on his right, he runs left. A span reaching backwards
    // would catch him.
    for (const v of [1.25, 2.25, 3]) {
      const right = away(32, 64, v)
      expect(right.p.y, `right v ${v}`).toBe(feet - h)
      expect(right.carrier, `right v ${v}`).toBeNull()
      const left = away(64, 52, -v)
      expect(left.p.y, `left v ${v}`).toBe(feet - h)
      expect(left.carrier, `left v ${v}`).toBeNull()
    }
  })

  it('a Pip stopped by a wall before he reaches the Echo is not caught by it', () => {
    const zones = findForceZones(UPDRAFT_MAP)
    const h = 14
    const feet = 100
    const wall: Box = { x: 96, y: 80, w: 2, h: 20 }
    for (const v of [2.25, 2.5, 3]) {
      const echo = { x: 98, y: feet + 0.5, prevX: 98, prevY: feet + 0.5, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F }
      const ride = rider({ x: 84, y: feet - h, vx: v, h }, [wall])
      applyForcesToEcho(echo, zones, UPDRAFT_MAP, 1, [], ride)
      expect(echo.y, `echo rises v ${v}`).toBeCloseTo(feet - 0.5, 6)
      expect(ride.p.y, `not caught v ${v}`).toBe(feet - h)
      expect(ride.carrier, `no carrier v ${v}`).toBeNull()
      // The same run without the wall reaches the Echo and is caught.
      const freeEcho = { x: 98, y: feet + 0.5, prevX: 98, prevY: feet + 0.5, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F }
      const free = rider({ x: 84, y: feet - h, vx: v, h })
      applyForcesToEcho(freeEcho, zones, UPDRAFT_MAP, 1, [], free)
      expect(free.p.y, `caught without the wall v ${v}`).toBeCloseTo(feet - 0.5 - h, 6)
      expect(free.carrier).toBe(freeEcho)
    }
  })
})

/** A rider scratch for the force pass, as the sim builds one. */
function rider(
  p: { x: number; y: number; vx: number; h: number; grounded?: boolean },
  solids: readonly Box[] = [],
): ForceRider {
  return {
    p: { x: p.x, y: p.y, vx: p.vx, vy: 0, h: p.h, grounded: p.grounded ?? false, climb: false },
    jumping: false,
    jumpHeld: false,
    onCargo: false,
    solids,
    carrier: null,
    caught: null,
    standingOn: null,
    dx: 0,
    carriedKinds: 0,
    jumpDx: 0,
    jumpCarrier: null,
    jumpVx: 0,
  }
}

describe('B. an older Echo less than 1 px below the one he stands on', () => {
  it('does not take him over, and he stays on the newer Echo when the older one dies', () => {
    const sim = createSim(UPDRAFT_MAP)
    const h = sim.player.h
    sim.player.x = 64
    sim.player.y = 300 - 8 - h
    sim.player.vy = 0
    sim.player.grounded = false
    // The older Echo is first in the list and dies sooner; the newer one is 0.5 px above it.
    sim.field.echoes.push({ x: 54, y: 300.5, prevX: 54, prevY: 300.5, w: ECHO_W, h: ECHO_H, life: 12 })
    sim.field.echoes.push({ x: 54, y: 300, prevX: 54, prevY: 300, w: ECHO_W, h: ECHO_H, life: 240 })
    const older = sim.field.echoes[0]
    const newer = sim.field.echoes[1]
    let landed = false
    for (let f = 0; f < 60; f++) {
      step(sim)
      if (!landed && sim.player.grounded && sim.player.onPlatform && Math.abs(sim.player.y + sim.player.h - newer.y) <= 1e-6) landed = true
      if (landed) {
        expect(sim.player.y + sim.player.h, `frame ${f} feet`).toBeLessThanOrEqual(newer.y + 1e-6)
      }
    }
    expect(landed, 'landed on the newer Echo').toBe(true)
    expect(sim.field.echoes.includes(older), 'older Echo died').toBe(false)
    expect(sim.player.grounded && sim.player.onPlatform, 'still on an Echo').toBe(true)
    expect(sim.player.y + sim.player.h, 'feet on the newer Echo').toBeCloseTo(newer.y, 6)
  })
})

describe('E. the catch keeps its guards', () => {
  it('does not catch a Pip rising faster than the Echo', () => {
    const sim = createSim(UPDRAFT_MAP)
    const h = sim.player.h
    const feet = 100
    sim.player.x = 64
    sim.player.y = feet - h
    sim.player.vx = 0
    sim.player.vy = -4
    sim.player.grounded = false
    sim.player.coyote = 0
    sim.field.echoes.push({ x: 54, y: feet, prevX: 54, prevY: feet, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    // Jump held: gravity 0.1875, so his speed after it is -3.8125, faster than the Echo's 1 px/f rise.
    step(sim, { jump: true })
    // Not lifted onto the Echo: his move is his own speed (plus the updraft's 0.25 on an airborne Pip).
    expect(sim.player.y).toBeCloseTo(feet - h - 3.8125 - 0.25, 6)
  })

  it('never catches a Pip on cargo', () => {
    // Pip rides a pallet under a solid container whose bottom meets his head on frame 18: a catch
    // would be blocked there and stop the Echo at his feet, so the Echo's rise shows the guard.
    const pallet = { look: 'pallet' as const, col: 3, row: 12, cols: 4, rows: 1, path: { axis: 'x' as const, tiles: 1, speed: 1, holdF: 1000 } }
    const container = { look: 'container' as const, col: 3, row: 8, cols: 4, rows: 2, solid: true, path: { axis: 'y' as const, tiles: 2, speed: 1, holdF: 0 } }
    const sim = createSim(UPDRAFT_MAP, undefined, { cargo: [pallet, container] })
    const deck = sim.cargo.cargo[0]
    const box = sim.cargo.cargo[1]
    sim.player.x = deck.x + 16
    sim.player.y = deck.y - sim.player.h
    for (let f = 0; f < 5; f++) step(sim)
    expect(sim.cargoRiding).toBe(0)
    for (let f = sim.frames; f < 17; f++) step(sim)
    expect(sim.frames).toBe(17)
    const feet = sim.player.y + sim.player.h
    sim.field.echoes.push({ x: sim.player.x - 10, y: feet, prevX: sim.player.x - 10, prevY: feet, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const echo = sim.field.echoes[0]
    step(sim)
    expect(box.y + box.h, 'container meets his head').toBeCloseTo(sim.player.y, 6)
    expect(sim.player.y + sim.player.h, 'not lifted').toBeCloseTo(deck.y, 6)
    expect(echo.y, 'Echo rises past him, not stopped at his feet').toBeCloseTo(feet - 1, 6)
  })
})

describe('a rising Echo lifts a Pip whose toe hangs over it from solid ground', () => {
  it('lifts him onto it, as cargo decks do', () => {
    const sim = createSim(LEFT_LEDGE_MAP)
    const h = sim.player.h
    // Standing on the ledge, his toe 1 px over the Echo's left edge; the Echo starts 1 px low so it
    // lands at the ledge top on the first frame and rises past his feet on the second.
    sim.player.x = 96 - 11
    sim.player.y = LEDGE_TOP - h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    sim.field.echoes.push({ x: 96, y: LEDGE_TOP + 1, prevX: 96, prevY: LEDGE_TOP + 1, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const echo = sim.field.echoes[0]
    step(sim)
    expect(sim.player.grounded && !sim.player.onPlatform, 'standing on solid ground').toBe(true)
    expect(sim.player.y + sim.player.h).toBeCloseTo(LEDGE_TOP, 6)
    step(sim)
    expect(sim.player.y + sim.player.h, 'lifted onto the Echo').toBeCloseTo(echo.y, 6)
    expect(echo.y).toBeCloseTo(LEDGE_TOP - 1, 6)
    expect(sim.player.grounded && sim.player.onPlatform, 'now on the Echo').toBe(true)
  })
})
