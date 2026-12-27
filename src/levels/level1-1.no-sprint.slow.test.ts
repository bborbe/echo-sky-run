/**
 * The search behind 1-1's promise that a player who does not sprint needs the Echo.
 *
 * It drives the real `stepPlayer` through every input a player has without the Echo and the sprint key,
 * on every frame, and follows every state it has not seen. States are merged on a fine grid (4 px across,
 * 2 px up and down, the exact speeds), so it is a very wide search and not a proof. The control is the
 * same search with a full sprint: it must find both ways across, and does.
 *
 * Enemies, items and the Nimbus are left out; the stomp bounce at the pit is in the fast sweep
 * (`level1-1.no-sprint.test.ts`).
 */
import { describe, expect, it } from 'vitest'
import { ACCEL, METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerState } from '../physics/player.ts'
import { findTile, parseLevel, SPAWN } from '../physics/tilemap.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'
import { LEVEL_ROWS, PIT, WELL } from './level1-1.level.ts'

const MAP = parseLevel(stripEnemiesAndItems(LEVEL_ROWS))
/** The resolution of vertical speed: both gravities are multiples of it. */
const VY_STEP = 0.1875

const COLS = 340
/** Two pixels a row, over the level's whole height and the 40 px above it. */
const ROWS = (MAP.rows * TILE) / 2 + 30
const VXS = 68
const VYS = 64

function stateIndex(p: PlayerState): number {
  const x = Math.round(p.x / 4)
  const y = Math.round(p.y / 2) + 20
  const vx = Math.round(p.vx / ACCEL) + 33
  const vy = Math.round(p.vy / VY_STEP) + 33
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS || vx < 0 || vx >= VXS || vy < 0 || vy >= VYS) {
    throw new Error(`state off the grid: ${JSON.stringify(p)}`)
  }
  return (((x * ROWS + y) * VXS + vx) * VYS + vy) * 4 + (p.grounded ? 1 : 0) + (p.coyote > 0 ? 2 : 0)
}

/** Search from a standstill at (x, feet) until `arrived` or until nothing new is left. */
function search(x: number, feet: number, h: number, sprint: boolean, arrived: (p: PlayerState) => boolean) {
  const start = createPlayer(x, feet - h, h)
  start.grounded = true
  // A sprinter arrives with a full meter; without the key the meter changes nothing.
  start.meter = sprint ? METER_MAX : 0
  const seen = new Uint8Array(Math.ceil((COLS * ROWS * VXS * VYS * 4) / 8))
  const stack: PlayerState[] = [start]
  let states = 0
  while (stack.length > 0) {
    const from = stack.pop()!
    for (const dir of [-1, 0, 1]) {
      for (const key of ['none', 'hold', 'press'] as const) {
        if (key === 'press' && !from.grounded && from.coyote === 0) continue
        const p = { ...from }
        stepPlayer(p, { left: dir < 0, right: dir > 0, jump: key !== 'none', jumpPressed: key === 'press', sprint }, MAP)
        if (p.y > MAP.rows * TILE) continue
        if (arrived(p)) return { arrived: true, states }
        const index = stateIndex(p)
        if ((seen[index >> 3]! & (1 << (index & 7))) !== 0) continue
        seen[index >> 3]! |= 1 << (index & 7)
        states += 1
        stack.push(p)
      }
    }
  }
  return { arrived: false, states }
}

describe('a player who does not sprint cannot finish 1-1 without an Echo', () => {
  const spawn = findTile(MAP, SPAWN)!
  const onPlankOrGallery = (p: PlayerState): boolean => p.grounded && p.y + p.h <= 15 * TILE
  const pastThePit = (p: PlayerState): boolean => p.grounded && p.x + PLAYER_W > (PIT.toCol + 1) * TILE

  for (const [size, h] of [['small', SMALL_H], ['super', SUPER_H]] as const) {
    it(`finds no way from the start onto the plank or the gallery (${size})`, () => {
      const run = search(spawn.x, spawn.y + TILE, h, false, onPlankOrGallery)
      expect(run.arrived).toBe(false)
      expect(run.states).toBeGreaterThan(1_000_000)
    })

    it(`finds no way from the gallery through the well and over the pit (${size})`, () => {
      const run = search(26 * TILE, 15 * TILE, h, false, pastThePit)
      expect(run.arrived).toBe(false)
      expect(run.states).toBeGreaterThan(1_000_000)
    })

    // The well stops the search above before it comes to the pit, so the pit is searched by itself as well.
    // There is less ground there: the whole search takes some 550,000 states.
    it(`finds no way from the plank out of the well over the pit (${size})`, () => {
      const run = search(WELL.plankCol * TILE, WELL.plankRow * TILE, h, false, pastThePit)
      expect(run.arrived).toBe(false)
      expect(run.states).toBeGreaterThan(500_000)
    })

    it(`finds both ways with a full sprint, so the search can find them (${size})`, () => {
      expect(search(spawn.x, spawn.y + TILE, h, true, onPlankOrGallery).arrived).toBe(true)
      // From the plank: the well between it and the gallery needs an Echo at a sprint too.
      expect(search(WELL.plankCol * TILE, WELL.plankRow * TILE, h, true, pastThePit).arrived).toBe(true)
    })
  }
})
