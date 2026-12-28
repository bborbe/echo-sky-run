// The Thirteenth Hour's Dream-Eater, driven through the real `stepSim` and `stepEnemies`: its patrol,
// its sense of the nearest Echo within 96 px, the walk toward it at 1 px/f, the 30-frame closing ring,
// the eat of a low Echo only (within one tile of its floor), the high Echo it cannot reach, the return
// to patrol when the Echo goes, the contact wind-up and the stomp.

import { describe, expect, it } from 'vitest'
import { placeEcho } from '../echo/echo.ts'
import { PLAYER_H, PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import {
  createEnemy,
  createEnemyField,
  DREAM_EATER_CHASE_SPEED,
  DREAM_EATER_REACH_PX,
  DREAM_EATER_RING_F,
  DREAM_EATER_SENSE_PX,
  DREAM_EATER_SPEED,
  stepEnemies,
  WINDUP_F,
} from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const W = 40
const FLOOR = 8
const FLOOR_Y = FLOOR * TILE
const EATER_COL = 20

/** A flat 40 x 10 room: floor row 8, spawn col 2, goal col 38, one Dream-Eater at `eaterCol`. */
function flatMap(eaterCol = EATER_COL): string[] {
  const g = Array.from({ length: 10 }, () => Array.from({ length: W }, () => '.'))
  for (let c = 0; c < W; c++) {
    g[FLOOR][c] = '#'
    g[FLOOR + 1][c] = '#'
  }
  for (let r = 0; r < 10; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  g[FLOOR - 1][2] = 'S'
  g[FLOOR - 1][eaterCol] = 'v'
  g[FLOOR - 1][W - 2] = 'F'
  return g.map((r) => r.join(''))
}

function simOf(rows: readonly string[] = flatMap()): SimState {
  return createSim(parseLevel(rows), NO_ASSISTS, {})
}

function eaterOf(sim: SimState) {
  const e = sim.enemies.enemies.find((enemy) => enemy.kind === 'dream-eater')
  if (e === undefined) throw new Error('no Dream-Eater in the room')
  return e
}

/** Place an Echo with its platform's top-left at (ex, ey), through the real `placeEcho`. */
function placeEchoAt(sim: SimState, ex: number, ey: number): void {
  placeEcho(sim.field, { x: ex + 10, y: ey - 14, w: PLAYER_W, h: PLAYER_H }, sim.map, 240)
}

describe('the Dream-Eater', () => {
  it('patrols at 0.5 px/f and turns at a wall', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    // Walk it right, away from Pip at his spawn, to the right wall.
    eater.eaterDir = 1
    eater.vx = DREAM_EATER_SPEED
    const start = eater.x
    for (let i = 0; i < 60; i++) stepSim(sim, STILL)
    expect(eater.x - start).toBeCloseTo(60 * DREAM_EATER_SPEED, 6)
    // At the wall it turns and walks back left at the same pace.
    for (let i = 0; i < 1000 && eater.vx >= 0; i++) stepSim(sim, STILL)
    expect(eater.vx).toBeLessThan(0)
  })

  it('senses the nearest Echo within 96 px and walks toward its column at 1 px/f', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    // A high Echo 40 px to the left (three tiles up): sensed, walked under, never eaten.
    const ex = Math.round(eater.x + eater.w / 2 - 40 - 16)
    placeEchoAt(sim, ex, FLOOR_Y - 3 * TILE)
    const start = eater.x
    for (let i = 0; i < 40; i++) stepSim(sim, STILL)
    expect(start - eater.x).toBeGreaterThan(30)
    expect(start - eater.x).toBeLessThanOrEqual(40 * DREAM_EATER_CHASE_SPEED + 1)
    // It stops under the Echo's column and never starts its ring: the Echo is out of reach.
    for (let i = 0; i < 120; i++) stepSim(sim, STILL)
    expect(Math.abs(eater.x + eater.w / 2 - (ex + 16))).toBeLessThanOrEqual(1)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('eats a low Echo after the 30-frame closing ring, and removes it from the field at once', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    // One tile above the floor, overlapping the eater's box: in reach from the first frame.
    const ex = Math.round(eater.x)
    placeEchoAt(sim, ex, FLOOR_Y - TILE)
    expect(FLOOR_Y - (FLOOR_Y - TILE + 4)).toBeLessThanOrEqual(DREAM_EATER_REACH_PX)
    for (let i = 0; i < DREAM_EATER_RING_F - 1; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(eater.eaterRing ?? 0).toBe(DREAM_EATER_RING_F - 1)
    stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)
    expect(eater.eaterRing ?? 0).toBe(0)
  })

  it('leaves a high Echo safe: it never rings or eats one three tiles up', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    placeEchoAt(sim, Math.round(eater.x), FLOOR_Y - 3 * TILE)
    for (let i = 0; i < 200; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(eater.eaterRing ?? 0).toBe(0)
  })

  it('ignores an Echo further than 96 px away', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    const ex = Math.round(eater.x + eater.w / 2 + DREAM_EATER_SENSE_PX + 20)
    placeEchoAt(sim, ex, FLOOR_Y - TILE)
    const start = eater.x
    for (let i = 0; i < 60; i++) stepSim(sim, STILL)
    // Patrol pace, not the chase: it walks away from the Echo, never toward it.
    expect(start - eater.x).toBeCloseTo(60 * DREAM_EATER_SPEED, 6)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('goes back to its patrol when the Echo fades before the ring closes', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    const ex = Math.round(eater.x)
    placeEchoAt(sim, ex, FLOOR_Y - TILE)
    // Place it with a short life: it fades before the 30-frame ring closes.
    sim.field.echoes[0]!.life = 10
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(eater.eaterEcho ?? null).toBeNull()
    const start = eater.x
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    expect(Math.abs(eater.x - start)).toBeCloseTo(20 * DREAM_EATER_SPEED, 6)
  })

  it('hurts Pip on contact only after the 18-frame wind-up', () => {
    const map = parseLevel(flatMap())
    const field = createEnemyField()
    const eater = createEnemy('dream-eater', 10 * TILE, FLOOR_Y - 16, 1)
    field.enemies.push(eater)
    const player = { x: eater.x + 2, y: FLOOR_Y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    // Inside the wind-up range, not yet touching: the wind-up fills.
    const near = { x: eater.x + 70, y: FLOOR_Y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F; i++) {
      const events = stepEnemies(field, near, 0, map)
      expect(events.hit).toBe(false)
    }
    const events = stepEnemies(field, player, 0, map)
    expect(events.hit).toBe(true)
  })

  it('is defeated by one stomp from above', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    // Drop Pip onto the eater's head.
    sim.player.x = eater.x + 2
    sim.player.y = eater.y - 48
    sim.player.vy = 0
    let stomped = false
    for (let i = 0; i < 60 && !stomped; i++) {
      stepSim(sim, STILL)
      if (sim.stomped.length > 0) stomped = true
    }
    expect(stomped).toBe(true)
    expect(sim.enemies.enemies.some((e) => e.kind === 'dream-eater')).toBe(false)
  })
})
