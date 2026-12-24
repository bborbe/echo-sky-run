// World 4's flowing water (`}`) and Spark-Eel (`Z`) in a World 5 lamp room (5-4 § 6 point 4): an Echo
// left in a lamp room's stream floats and drifts with the current, the eel's shock destroys it and the
// lamp is lit again, the restart rule counts Pip floating in flowing water, and a lamp room never
// restarts by itself.

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { eelPhase, zoneOfKind } from './forces.ts'
import type { EchoRoomRule } from './echo-rooms.ts'
import { createSim, RESTART_GRACE_F, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

const COLS = 30
/** A 30 x 5 stream room: spawn col 2, goal col 28, bank row 2, water cols 8..27 (rows 2..3), eel col 14. */
function streamMap(): ReturnType<typeof parseLevel> {
  const rows = Array.from({ length: 5 }, () => Array.from({ length: COLS }, () => '.'))
  rows[0]![2] = 'S'
  rows[0]![29] = 'F'
  for (let c = 0; c < COLS; c++) {
    const water = c >= 8 && c <= 27
    rows[2]![c] = water ? '}' : '#'
    rows[3]![c] = water ? '}' : '#'
    rows[4]![c] = '#'
  }
  rows[2]![14] = 'Z'
  return parseLevel(rows.map((r) => r.join('')))
}

const MAP = streamMap()
/** The lamp on the left bank, at col 4, foot on the bank row 2. */
const LAMP = { col: 4, row: 2 }

function lampRooms(): EchoRoomRule[] {
  return [
    {
      echoes: 1,
      picture: 'drifts',
      sign: { col: 0, row: 0 },
      won: [{ col: 29, row: 0, cols: 1, rows: 5 }],
      lamp: LAMP,
    },
  ]
}

function limitedRooms(): EchoRoomRule[] {
  return [
    {
      echoes: 1,
      picture: 'drifts',
      sign: { col: 0, row: 0 },
      won: [{ col: 29, row: 0, cols: 1, rows: 5 }],
    },
  ]
}

/** Walk right (sprint or walk) until Pip's x reaches `x`. */
function walkTo(sim: SimState, x: number, sprint = false, dir: -1 | 1 = 1): void {
  for (let f = 0; f < 400; f++) {
    if (dir > 0 ? sim.player.x >= x : sim.player.x <= x) return
    stepSim(sim, key(dir, false, false, sprint))
  }
  throw new Error(`Pip never reached x ${x} (at ${sim.player.x})`)
}

/** Walk to `x` and brake to a stop there (the walk slides otherwise and could touch the lamp). */
function settleAt(sim: SimState, x: number, sprint = false): void {
  for (let f = 0; f < 300; f++) {
    const p = sim.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return
    const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
    stepSim(sim, Math.abs(stop - x) < 2 ? IDLE : key(stop < x ? 1 : -1, false, false, sprint))
  }
  throw new Error(`Pip never settled at x ${x} (at ${sim.player.x})`)
}

describe('flowing water and the Spark-Eel in a lamp room', () => {
  it('an Echo left in the lamp room’s stream drifts with the current, and the eel’s shock destroys it and lights the lamp', () => {
    const sim = createSim(MAP, NO_ASSISTS, { echoRooms: lampRooms() })
    // Take the lamp's ghost and wade into the stream just past the bank, left of the eel's stretch.
    walkTo(sim, LAMP.col * TILE + 8)
    expect(sim.lampGhost).toBe('carried')
    settleAt(sim, 7 * TILE + 2)
    walkTo(sim, 9 * TILE + 2)
    // Put the cycle 90 frames in, so the Echo drifts into the stretch (cols 12..16) by the shock.
    sim.frames = 90
    expect(eelPhase(sim.frames + 1)).toBe('calm')
    expect(zoneOfKind({ x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h + 2 }, sim.forceZones, 'flowing-water')).not.toBeNull()
    stepSim(sim, { ...IDLE, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.lampGhost).toBe('out')
    const placedAt = sim.frames
    const placed = sim.field.echoes[0]!
    const x0 = placed.x
    const y0 = placed.y
    // Ten frames in the current: the Echo drifts right at 1 px/f.
    for (let f = 0; f < 10; f++) stepSim(sim, IDLE)
    expect(sim.field.echoes, 'still in the calm').toHaveLength(1)
    expect(sim.field.echoes[0]!.x - x0).toBeCloseTo(10, 5)
    expect(sim.field.echoes[0]!.y).toBeLessThanOrEqual(y0)
    // Back onto the bank, clear of the stretch, before the shock.
    settleAt(sim, 7 * TILE + 2)
    expect(sim.player.y + sim.player.h).toBe(2 * TILE)
    // The shock destroys the Echo and the ghost flies home into the lamp; the room never restarts.
    for (let f = 0; f < 120 && sim.field.echoes.length > 0; f++) stepSim(sim, IDLE)
    expect(sim.frames - placedAt, 'the shock took it long before its 240-frame life').toBeLessThan(240)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.lampGhost).toBe('home')
    expect(sim.roomRestarts).toBe(0)
    expect(sim.deaths).toBe(0)
  })

  it('an Echo left in the calm drifts clear of the stretch and is not struck: it lives out its 240 frames', () => {
    const sim = createSim(MAP, NO_ASSISTS, { echoRooms: lampRooms() })
    walkTo(sim, LAMP.col * TILE + 8)
    settleAt(sim, 7 * TILE + 2)
    walkTo(sim, 13 * TILE + 4)
    // Place it at the start of a calm cycle, so the whole announcement passes while it drifts out.
    sim.frames = 240
    stepSim(sim, { ...IDLE, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    const placedAt = sim.frames
    // Back to the bank: the current carries it 1 px/f to the right, out of the eel's stretch.
    settleAt(sim, 7 * TILE + 2)
    // The shock comes and goes (frame 195 of the next cycle): the Echo is past the stretch and survives it.
    let sawShock = false
    for (let f = 0; f < 260 && sim.field.echoes.length > 0; f++) {
      stepSim(sim, IDLE)
      if (eelPhase(sim.frames) === 'shock') sawShock = true
    }
    expect(sawShock, 'the shock fired').toBe(true)
    expect(sim.frames - placedAt, 'it lived out its 240 frames, not struck').toBeGreaterThanOrEqual(239)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.lampGhost).toBe('home')
    expect(sim.deaths).toBe(0)
  })

  it('the restart rule counts Pip floating in flowing water: with the supply spent he restarts after the grace', () => {
    const sim = createSim(MAP, NO_ASSISTS, { echoRooms: limitedRooms() })
    // No lamp: one Echo in hand. Leave it in the air over the bank, then wade into the still water
    // right of the eel's stretch and float there while it fades.
    walkTo(sim, 6 * TILE + 8)
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    for (let f = 0; f < 6; f++) stepSim(sim, { ...IDLE, jump: true })
    stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.echoesLeft).toBe(0)
    for (let f = 0; f < 60 && !sim.player.grounded; f++) stepSim(sim, IDLE)
    walkTo(sim, 18 * TILE + 2)
    for (let f = 0; f < 400 && sim.field.echoes.length > 0; f++) stepSim(sim, IDLE)
    expect(sim.field.echoes).toHaveLength(0)
    // He floats in the flowing water: not grounded, outside the won place, no Echo left.
    let maxHold = 0
    let heldWhileFloating = false
    for (let f = 0; f < RESTART_GRACE_F + 10 && sim.roomRestarts === 0; f++) {
      const box = { x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h + 2 }
      const floating = zoneOfKind(box, sim.forceZones, 'flowing-water') !== null
      if (sim.restartHold > maxHold) {
        maxHold = sim.restartHold
        heldWhileFloating = floating && !sim.player.grounded
      }
      stepSim(sim, IDLE)
    }
    expect(maxHold).toBe(RESTART_GRACE_F - 1)
    expect(heldWhileFloating, 'the grace counted while he floated in flowing water').toBe(true)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.player.x).toBe(2 * TILE)
  })

  it('a lamp room never restarts by itself, even with the ghost out and Pip floating in flowing water', () => {
    const sim = createSim(MAP, NO_ASSISTS, { echoRooms: lampRooms() })
    walkTo(sim, LAMP.col * TILE + 8)
    expect(sim.lampGhost).toBe('carried')
    settleAt(sim, 7 * TILE + 2)
    walkTo(sim, 18 * TILE + 2)
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
    expect(sim.lampGhost).toBe('out')
    for (let f = 0; f < 320 && sim.field.echoes.length > 0; f++) stepSim(sim, IDLE)
    expect(sim.lampGhost).toBe('home')
    for (let f = 0; f < RESTART_GRACE_F * 3; f++) stepSim(sim, IDLE)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.deaths).toBe(0)
  })
})
