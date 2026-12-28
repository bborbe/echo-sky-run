// The Thirteenth Hour's Dream-Eater, driven through the real `stepSim` and `stepEnemies`: its patrol,
// its sense of the nearest Echo within 96 px, the walk toward it at 1 px/f, the 30-frame closing ring,
// the eat of a low Echo only (the board's underside at most 16 px over its floor), the high Echo it
// cannot reach, the ledge it will not step off, the stomp that saves the Echo on the closing frame,
// the return to patrol when the Echo goes, the contact wind-up and the stomp.

import { describe, expect, it } from 'vitest'
import { placeEcho } from '../echo/echo.ts'
import { PLAYER_H, PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import {
  createEnemy,
  createEnemyField,
  DREAM_EATER_CHASE_SPEED,
  DREAM_EATER_RING_F,
  DREAM_EATER_SENSE_PX,
  DREAM_EATER_SPEED,
  stepEnemies,
  WINDUP_F,
} from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import type { ProfileRules } from '../toolkit/level.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const W = 40
const FLOOR = 8
const FLOOR_Y = FLOOR * TILE
const EATER_COL = 20

/** A flat 40 x 10 room: floor row 8, spawn col 2, goal col 38, one Dream-Eater at `eaterCol`. */
function flatMap(eaterCol = EATER_COL, gap: readonly [number, number] | null = null): string[] {
  const g = Array.from({ length: 10 }, () => Array.from({ length: W }, () => '.'))
  for (let c = 0; c < W; c++) {
    g[FLOOR][c] = '#'
    g[FLOOR + 1][c] = '#'
  }
  if (gap !== null) for (let c = gap[0]; c <= gap[1]; c++) g[FLOOR][c] = '.'
  for (let r = 0; r < 10; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  g[FLOOR - 1][2] = 'S'
  g[FLOOR - 1][eaterCol] = 'v'
  g[FLOOR - 1][W - 2] = 'F'
  return g.map((r) => r.join(''))
}

function simOf(rows: readonly string[] = flatMap(), rules: ProfileRules = {}): SimState {
  return createSim(parseLevel(rows), NO_ASSISTS, rules)
}

function eaterOf(sim: SimState) {
  const e = sim.enemies.enemies.find((enemy) => enemy.kind === 'dream-eater')
  if (e === undefined) throw new Error('no Dream-Eater in the room')
  return e
}

/** Place an Echo with its platform's top-left at (ex, ey), through the real `placeEcho`, and prove it landed there. */
function placeEchoAt(sim: SimState, ex: number, ey: number, momentumVx: number | null = null): void {
  // The fixture refills the airtime charge, so a test can place more than one Echo without landing.
  sim.field.airCharges = 1
  const placed = placeEcho(sim.field, { x: ex + 10, y: ey - PLAYER_H, w: PLAYER_W, h: PLAYER_H }, sim.map, 240, false, momentumVx)
  expect(placed).toBe(true)
  const echo = sim.field.echoes[sim.field.echoes.length - 1]!
  expect([echo.x, echo.y]).toEqual([ex, ey])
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
    // Exactly the chase pace, and it stops under the Echo's column and never starts its ring.
    expect(start - eater.x).toBeCloseTo(40 * DREAM_EATER_CHASE_SPEED, 6)
    for (let i = 0; i < 120; i++) stepSim(sim, STILL)
    expect(Math.abs(eater.x + eater.w / 2 - (ex + 16))).toBeLessThanOrEqual(1)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('eats an Echo whose board underside is 16 px over the floor, after the 30-frame ring', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    // Board underside 16 px over the floor: the exact reach. Overlapping the eater's box.
    const ex = Math.round(eater.x)
    placeEchoAt(sim, ex, FLOOR_Y - 16 - 4)
    expect(FLOOR_Y - (FLOOR_Y - 16)).toBe(16)
    for (let i = 0; i < DREAM_EATER_RING_F - 1; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(eater.eaterRing ?? 0).toBe(DREAM_EATER_RING_F - 1)
    stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)
    expect(eater.eaterRing ?? 0).toBe(0)
  })

  it('leaves an Echo whose board underside is 17 px over the floor safe', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    placeEchoAt(sim, Math.round(eater.x), FLOOR_Y - 17 - 4)
    for (let i = 0; i < 200; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(eater.eaterRing ?? 0).toBe(0)
  })

  it('does not run its ring while it is falling: it waits until it stands on a floor', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    // The eater starts in the air with the Echo in reach of its feet; it must fall first.
    eater.y = FLOOR_Y - 34
    eater.vy = 0
    placeEchoAt(sim, Math.round(eater.x), FLOOR_Y - 16 - 4)
    stepSim(sim, STILL)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
    for (let i = 0; i < 80 && sim.field.echoes.length > 0; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)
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
    placeEchoAt(sim, ex, FLOOR_Y - 16 - 4)
    const start = eater.x
    for (let i = 0; i < 60; i++) stepSim(sim, STILL)
    // Patrol pace, not the chase: it walks away from the Echo, never toward it.
    expect(start - eater.x).toBeCloseTo(60 * DREAM_EATER_SPEED, 6)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('stands still at the edge of its floor while it wants an Echo, and turns there only on patrol', () => {
    // A gap at cols 15..17: the eater at col 14 stops at its edge; with no Echo it turns and never falls.
    const gap: readonly [number, number] = [15, 17]
    const chasing = simOf(flatMap(14, gap))
    const eater = eaterOf(chasing)
    // A high Echo across the gap, within 96 px: sensed, but across the gap it cannot walk.
    placeEchoAt(chasing, 16 * TILE, FLOOR_Y - 3 * TILE)
    const at = eater.x
    for (let i = 0; i < 60; i++) stepSim(chasing, STILL)
    expect(eater.x).toBe(at)
    expect(eater.vx).toBe(0)
    expect(eater.y).toBe(FLOOR_Y - 16)
    expect(chasing.deaths).toBe(0)

    const patrolling = simOf(flatMap(14, gap))
    const walker = eaterOf(patrolling)
    walker.eaterDir = 1
    walker.vx = DREAM_EATER_SPEED
    for (let i = 0; i < 60; i++) stepSim(patrolling, STILL)
    // It reached the edge, turned, and walked back left without falling in.
    expect(walker.vx).toBeLessThan(0)
    expect(walker.x).toBeLessThan(at)
    expect(walker.y).toBe(FLOOR_Y - 16)
  })

  it('goes back to its patrol when the Echo fades before the ring closes', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    const ex = Math.round(eater.x)
    placeEchoAt(sim, ex, FLOOR_Y - 16 - 4)
    // A short life: it fades before the 30-frame ring closes.
    sim.field.echoes[0]!.life = 10
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)
    expect(eater.eaterRing ?? 0).toBe(0)
    expect(eater.eaterEcho ?? null).toBeNull()
    const start = eater.x
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    expect(Math.abs(eater.x - start)).toBeCloseTo(20 * DREAM_EATER_SPEED, 6)
  })

  it('with two Echoes in reach eats the nearer one first', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    const near = Math.round(eater.x) + 8
    const far = Math.round(eater.x) - 40
    placeEchoAt(sim, far, FLOOR_Y - 16 - 4)
    placeEchoAt(sim, near, FLOOR_Y - 16 - 4)
    for (let i = 0; i < 80 && sim.field.echoes.length === 2; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.echoes[0]!.x).toBe(far)
  })

  it('is outrun by a moving Echo that keeps ahead of it', () => {
    const sim = simOf(flatMap(), { momentumEcho: true })
    const eater = eaterOf(sim)
    // A momentum Echo 40 px right of the eater, drifting right at the eater's chase pace: the gap stays 40 px.
    const ex = Math.round(eater.x) + 40
    placeEchoAt(sim, ex, FLOOR_Y - 16 - 4, 1)
    const before = sim.field.echoes[0]!.x
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    expect(echo!.x - before).toBeCloseTo(20 * 1, 6)
    // It never gets close enough to bite: the Echo stays in the field.
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('a stomp on the closing frame defeats it and saves the Echo', () => {
    const sim = simOf()
    const eater = eaterOf(sim)
    placeEchoAt(sim, Math.round(eater.x), FLOOR_Y - 16 - 4)
    // Run the ring to the frame before it closes.
    for (let i = 0; i < DREAM_EATER_RING_F - 1; i++) stepSim(sim, STILL)
    expect(eater.eaterRing ?? 0).toBe(DREAM_EATER_RING_F - 1)
    // Drop Pip onto the eater's head on that very frame.
    sim.player.x = eater.x + 2
    sim.player.y = eater.y - 12
    sim.player.vy = 2
    sim.player.grounded = false
    stepSim(sim, STILL)
    expect(sim.stomped.length).toBeGreaterThan(0)
    expect(sim.enemies.enemies.some((e) => e.kind === 'dream-eater')).toBe(false)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('hurts Pip on contact only after the 18-frame wind-up, held in contact throughout', () => {
    const map = parseLevel(flatMap())
    const field = createEnemyField()
    const eater = createEnemy('dream-eater', 10 * TILE, FLOOR_Y - 16, 1)
    field.enemies.push(eater)
    // Pip overlapping the eater from the first frame: no hit until the wind-up has filled.
    const touching = { x: eater.x + 2, y: FLOOR_Y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F - 1; i++) {
      const events = stepEnemies(field, touching, 0, map)
      expect(events.hit, `frame ${i}`).toBe(false)
    }
    const events = stepEnemies(field, touching, 0, map)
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
