// World 5's Royal Chaser (level 5-2 § 5), driven through the real `stepSim`: his box and floor, the
// room he wakes in, his two prey (Pip, or the newest ghost while the lamp is dark), the 18-frame turn,
// the 3 px/f chase along his floor, the catch that restarts the room at its flag (small, grown, and
// during invincibility), the shell that does nothing, the 30-frame stand after a restart, and the
// plate that only presses while he stands still on it.

import { describe, expect, it } from 'vitest'
import { PLAYER_W, SUPER_H, TILE } from '../physics/constants.ts'
import { createPlayer } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import {
  createEnemy,
  createEnemyField,
  ROYAL_CHASER_H,
  ROYAL_CHASER_SPEED,
  ROYAL_CHASER_STAND_F,
  ROYAL_CHASER_TURN_F,
  ROYAL_CHASER_W,
  royalChaserFloor,
  stepEnemies,
  type Enemy,
} from './enemies.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'
import { switchPressed } from './switches.ts'
import type { EchoRoomRule } from './echo-rooms.ts'
import { cloneSim, stateKey } from '../toolkit/reachability.ts'

function setLamp(sim: SimState, state: 'home' | 'carried' | 'out'): void {
  sim.lampGhost = state
  if (sim.lampGhosts.length > 0) sim.lampGhosts[0] = state
}

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...STILL, right: true }
const LEFT: SimInput = { ...STILL, left: true }

const W = 40
const FLOOR = 8
const ROWS = 10
const SHELF_ROW = 4

interface FlatOptions {
  readonly spawn?: number
  readonly goal?: number
  readonly chasers?: readonly number[]
  readonly plate?: number
  /** A solid shelf at row 4 from col `from` to `to`: Pip can stand over the chaser and be safe. */
  readonly shelf?: { readonly from: number; readonly to: number }
  readonly gap?: readonly [number, number]
  readonly checkpoint?: number
}

/** A flat 40 x 10 room: floor row 8, solid walls at both edges, one `u` per chaser column. */
function flatMap(o: FlatOptions = {}): string[] {
  const g = Array.from({ length: ROWS }, () => Array.from({ length: W }, () => '.'))
  for (let r = 0; r < ROWS; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  for (let c = 1; c < W - 1; c++) {
    g[FLOOR][c] = '#'
    g[FLOOR + 1][c] = '#'
  }
  if (o.gap !== undefined) for (let c = o.gap[0]; c <= o.gap[1]; c++) g[FLOOR][c] = '.'
  if (o.shelf !== undefined) for (let c = o.shelf.from; c <= o.shelf.to; c++) g[SHELF_ROW][c] = '#'
  g[FLOOR - 1][o.spawn ?? 2] = 'S'
  for (const col of o.chasers ?? []) g[FLOOR - 1][col] = 'u'
  if (o.plate !== undefined) g[FLOOR - 1][o.plate] = 's'
  if (o.checkpoint !== undefined) g[FLOOR - 1][o.checkpoint] = 'C'
  g[FLOOR - 1][o.goal ?? W - 2] = 'F'
  return g.map((r) => r.join(''))
}

function room(echoes: number | null, lampCol?: number): EchoRoomRule {
  return {
    echoes,
    picture: 'moves',
    sign: { col: 1, row: 1 },
    won: [{ col: 0, row: 0, cols: W, rows: ROWS }],
    ...(lampCol === undefined ? {} : { lamp: { col: lampCol, row: FLOOR } }),
  }
}

function simOf(rows: readonly string[], rules: Parameters<typeof createSim>[2] = {}): SimState {
  return createSim(parseLevel(rows), NO_ASSISTS, rules)
}

const chasers = (sim: SimState): Enemy[] => sim.enemies.enemies.filter((e) => e.kind === 'royal-chaser')

/** Stand Pip at `x` on the floor (or on the shelf at row 4), ready for the step. */
function placePip(sim: SimState, x: number, o: { power?: 'small' | 'super'; shelf?: boolean } = {}): void {
  const h = o.power === 'super' ? SUPER_H : 14
  const feet = o.shelf === true ? SHELF_ROW * TILE : FLOOR * TILE
  const p = createPlayer(x, feet - h, h)
  p.grounded = true
  sim.player = p
  sim.power = o.power ?? 'small'
}

/** Hold Pip on the shelf at his column (he stays grounded there; nothing else moves). */
function keepOnShelf(sim: SimState, x: number, power: 'small' | 'super' = 'small'): void {
  const h = power === 'super' ? SUPER_H : 14
  sim.player.x = x
  sim.player.y = SHELF_ROW * TILE - h
  sim.player.vy = 0
  sim.player.grounded = true
}

describe('the Royal Chaser’s box and floor (rules 1 and 2)', () => {
  it('is 16 wide and 36 high, feet on the cell floor', () => {
    const sim = simOf(flatMap({ chasers: [20] }))
    const [c] = chasers(sim)
    expect(c).toMatchObject({ w: ROYAL_CHASER_W, h: ROYAL_CHASER_H })
    expect(c!.w).toBe(16)
    expect(c!.h).toBe(36)
    expect(c!.y + c!.h).toBe(FLOOR * TILE)
  })

  it('finds his floor at load: a run of solid tiles up to a gap or a one-tile step, never beyond', () => {
    // Floor cols 1..38 with a gap at 24..25: the floor runs from the wall at 0 to the gap's edge at 24.
    const map = parseLevel(flatMap({ chasers: [20], gap: [24, 25] }))
    const floor = royalChaserFloor(map, 20 * TILE, FLOOR * TILE - ROYAL_CHASER_H, ROYAL_CHASER_W, ROYAL_CHASER_H)
    expect(floor).toEqual({ left: 1 * TILE, right: 24 * TILE })
    // A step of one tile at col 12 stops it on the left: floor cols 13..38.
    const g = Array.from({ length: ROWS }, () => Array.from({ length: W }, () => '.'))
    for (let r = 0; r < ROWS; r++) {
      g[r][0] = '#'
      g[r][W - 1] = '#'
    }
    for (let c = 1; c < W - 1; c++) {
      g[FLOOR][c] = '#'
      g[FLOOR + 1][c] = '#'
    }
    g[FLOOR - 1][12] = '#'
    g[FLOOR - 2][12] = '#'
    const stepped = parseLevel(g.map((r) => r.join('')))
    const f2 = royalChaserFloor(stepped, 20 * TILE, FLOOR * TILE - ROYAL_CHASER_H, ROYAL_CHASER_W, ROYAL_CHASER_H)
    expect(f2.left).toBe(13 * TILE)
  })

  it('never leaves his floor: clamped at the gap edge however far his prey stands', () => {
    // Pip stands on the shelf over the right side; the chaser runs right to the gap's edge at col 24.
    const sim = simOf(flatMap({ chasers: [20], gap: [24, 25], shelf: { from: 26, to: 38 } }))
    placePip(sim, 34 * TILE, { shelf: true })
    const [c] = chasers(sim)
    for (let i = 0; i < 200; i++) stepSim(sim, STILL)
    expect(c!.x + c!.w).toBe(24 * TILE)
    expect(c!.y + c!.h).toBe(FLOOR * TILE)
  })
})

describe('the room he wakes in (rule 3)', () => {
  it('is awake only while Pip is in the room that holds his start cell', () => {
    const rows = flatMap({ spawn: 2, chasers: [5, 25], checkpoint: 15, shelf: { from: 1, to: 38 } })
    const rules = { echoRooms: [room(null), room(null)] }
    const sim = simOf(rows, rules)
    const [first, second] = chasers(sim)
    const secondX = second!.x
    // Room 0: Pip stands on the shelf at col 2, safe over the chaser. The first hunts him; the
    // second (room 1) stands at his start.
    placePip(sim, 2 * TILE, { shelf: true })
    for (let i = 0; i < 40; i++) stepSim(sim, STILL)
    expect(sim.echoRoom).toBe(0)
    expect(first!.x).toBeLessThan(5 * TILE)
    expect(second!.x).toBe(secondX)
    expect(second!.chaserState).toBe('home')
    // Walk right along the shelf past the flag at col 15: room 1. The first is back at his start
    // asleep, the second wakes and hunts.
    for (let i = 0; i < 400 && sim.echoRoom === 0; i++) stepSim(sim, RIGHT)
    expect(sim.echoRoom).toBe(1)
    for (let i = 0; i < 40; i++) stepSim(sim, STILL)
    expect(first!.x).toBe(first!.baseX)
    expect(first!.chaserState).toBe('home')
    expect(second!.x).not.toBe(secondX)
  })
})

describe('his two prey (rule 4)', () => {
  it('hunts Pip while the lamp burns or the ghost is home; hunts the ghost while it is out', () => {
    const rows = flatMap({ spawn: 2, chasers: [20], shelf: { from: 1, to: 38 } })
    const rules = { echoRooms: [room(1, 5)] }
    const sim = simOf(rows, rules)
    const [c] = chasers(sim)
    expect(sim.lampGhost).toBe('home')
    // Pip stands on the shelf at col 10: the chaser rolls left toward him while the ghost is in the lamp.
    placePip(sim, 10 * TILE, { shelf: true })
    for (let i = 0; i < 30; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('pip')
    expect(c!.x + c!.w / 2).toBeLessThan(20 * TILE + 8)
    // Ghost carried (lamp still burning, no ghost out): he still hunts Pip.
    setLamp(sim, 'carried')
    sim.echoesLeft = 1
    for (let i = 0; i < 30; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('pip')
    // The ghost is out over col 14: the lamp is dark — he turns to the ghost.
    sim.field.echoes.push({ x: 14 * TILE - 10, y: SHELF_ROW * TILE, w: 32, h: 4, life: 240, maxLife: 240 })
    setLamp(sim, 'out')
    sim.echoesLeft = 0
    for (let i = 0; i < 4; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('ghost')
    // Pip moves to the far left: the chaser goes for the ghost's column, not Pip's.
    placePip(sim, 3 * TILE, { shelf: true })
    for (let i = 0; i < 80; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('ghost')
    expect(Math.abs(c!.x + c!.w / 2 - (14 * TILE - 10 + 16))).toBeLessThan(1)
    // The ghost fades: back to Pip, after the turn.
    sim.field.echoes.length = 0
    setLamp(sim, 'home')
    for (let i = 0; i < ROYAL_CHASER_TURN_F + 2; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('pip')
  })

  it('with no lamp, hunts the newest ghost only once the supply is empty', () => {
    const rows = flatMap({ spawn: 2, chasers: [20], shelf: { from: 1, to: 38 } })
    const rules = { echoRooms: [room(2)] }
    const sim = simOf(rows, rules)
    const [c] = chasers(sim)
    placePip(sim, 10 * TILE, { shelf: true })
    // One ghost out of two: the supply is not empty — he still hunts Pip.
    sim.field.echoes.push({ x: 14 * TILE - 10, y: SHELF_ROW * TILE, w: 32, h: 4, life: 240, maxLife: 240 })
    sim.echoesLeft = 1
    for (let i = 0; i < 30; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('pip')
    // Both spent: the newest ghost (the last in the list) is his prey.
    sim.field.echoes.push({ x: 30 * TILE - 10, y: SHELF_ROW * TILE, w: 32, h: 4, life: 240, maxLife: 240 })
    sim.echoesLeft = 0
    for (let i = 0; i < ROYAL_CHASER_TURN_F + 100; i++) stepSim(sim, STILL)
    expect(c!.chaserPrey).toBe('ghost')
    expect(Math.abs(c!.x + c!.w / 2 - (30 * TILE - 10 + 16))).toBeLessThan(1)
  })
})

describe('the turn and the chase (rule 5)', () => {
  it('stands and turns for 18 frames when his target changes, then moves at most 3 px a frame', () => {
    const rows = flatMap({ spawn: 2, chasers: [30], shelf: { from: 1, to: 38 } })
    const rules = { echoRooms: [room(1, 5)] }
    const sim = simOf(rows, rules)
    const [c] = chasers(sim)
    placePip(sim, 10 * TILE, { shelf: true })
    for (let i = 0; i < 10; i++) stepSim(sim, STILL)
    const at = c!.x
    // Target changes to a ghost left of him: 18 frames standing and turning, no move.
    sim.field.echoes.push({ x: 6 * TILE - 10, y: SHELF_ROW * TILE, w: 32, h: 4, life: 240, maxLife: 240 })
    setLamp(sim, 'out')
    sim.echoesLeft = 0
    for (let i = 0; i < ROYAL_CHASER_TURN_F; i++) {
      stepSim(sim, STILL)
      expect(c!.x, `turn frame ${i}`).toBe(at)
      expect(c!.chaserState).toBe('turn')
      expect(c!.chaserLook).toBe('turn')
    }
    // The next frame he rolls at 3 px/f toward the ghost.
    stepSim(sim, STILL)
    expect(c!.chaserState).toBe('ghost')
    expect(at - c!.x).toBeCloseTo(ROYAL_CHASER_SPEED, 5)
  })

  it('starts the 18 frames again when the target changes back while he turns, and never turns twice', () => {
    const rows = flatMap({ spawn: 2, chasers: [30], shelf: { from: 1, to: 38 } })
    const sim = simOf(rows, { echoRooms: [room(1, 5)] })
    const [c] = chasers(sim)
    placePip(sim, 10 * TILE, { shelf: true })
    for (let i = 0; i < 10; i++) stepSim(sim, STILL)
    const at = c!.x
    // A ghost that lives only 6 more frames: he begins to turn to it, and it is gone.
    sim.field.echoes.push({ x: 6 * TILE - 10, y: SHELF_ROW * TILE, w: 32, h: 4, life: 6, maxLife: 240 })
    setLamp(sim, 'out')
    sim.echoesLeft = 0
    for (let i = 0; i < 40 && sim.field.echoes.length > 0; i++) stepSim(sim, STILL)
    expect(c!.chaserState).toBe('turn')
    let still = 0
    while (c!.x === at && still < 60) {
      stepSim(sim, STILL)
      still += 1
    }
    expect(still, 'he stands about 18 frames from the change back').toBeLessThanOrEqual(ROYAL_CHASER_TURN_F + 2)
    // From the first step on he keeps rolling after Pip.
    for (let i = 0; i < 20; i++) {
      const last = c!.x
      stepSim(sim, STILL)
      expect(c!.chaserState, `frame ${i} after setting off`).toBe('hunt')
      expect(last - c!.x).toBeCloseTo(ROYAL_CHASER_SPEED, 5)
    }
  })

  it('moves at most 3 px a frame and comes to rest right under the ghost', () => {
    const rows = flatMap({ spawn: 2, chasers: [5], shelf: { from: 1, to: 38 } })
    const rules = { echoRooms: [room(1, 5)] }
    const sim = simOf(rows, rules)
    const [c] = chasers(sim)
    placePip(sim, 10 * TILE, { shelf: true })
    sim.field.echoes.push({ x: 25 * TILE - 10, y: FLOOR * TILE - 10, w: 32, h: 4, life: 240, maxLife: 240 })
    setLamp(sim, 'out')
    sim.echoesLeft = 0
    let last = c!.x
    let moved = 0
    for (let i = 0; i < 120; i++) {
      stepSim(sim, STILL)
      expect(Math.abs(c!.x - last)).toBeLessThanOrEqual(ROYAL_CHASER_SPEED + 1e-9)
      if (c!.x !== last) moved += 1
      last = c!.x
    }
    expect(moved).toBeGreaterThan(100)
    expect(c!.x + c!.w / 2).toBeCloseTo(25 * TILE - 10 + 16, 5)
    expect(c!.chaserWay).toBe(0)
    expect(c!.chaserLook).toBe('reach')
  })

  it('looks up when his prey is over his head', () => {
    const rows = flatMap({ spawn: 14, chasers: [20], shelf: { from: 12, to: 16 } })
    const sim = simOf(rows)
    const [c] = chasers(sim)
    // Pip stands on the shelf over col 14, three rows above the chaser's head.
    placePip(sim, 14 * TILE, { shelf: true })
    for (let i = 0; i < 120; i++) {
      keepOnShelf(sim, 14 * TILE)
      stepSim(sim, STILL)
    }
    expect(c!.chaserWay).toBe(0)
    expect(c!.chaserLook).toBe('lookUp')
  })
})

describe('the catch (rule 6)', () => {
  it('catches small Pip: the room restarts at its flag and it counts as a death', () => {
    const sim = simOf(flatMap({ spawn: 2, chasers: [8] }))
    placePip(sim, 6 * TILE)
    for (let i = 0; i < 200 && sim.deaths === 0; i++) stepSim(sim, LEFT)
    expect(sim.deaths).toBe(1)
    // Back at the level's start (the spawn flag at col 2) as small Pip.
    expect(sim.player.x).toBeGreaterThanOrEqual(2 * TILE)
    expect(sim.player.x).toBeLessThan(3 * TILE)
    expect(sim.power).toBe('small')
  })

  it('catches grown Pip too, and during the frames of invincibility', () => {
    const sim = simOf(flatMap({ spawn: 2, chasers: [8] }))
    placePip(sim, 6 * TILE, { power: 'super' })
    sim.invuln = 90
    for (let i = 0; i < 100 && sim.deaths === 0; i++) stepSim(sim, LEFT)
    expect(sim.deaths).toBe(1)
    expect(sim.power).toBe('small')
  })

  it('cannot be stomped: landing on his head catches', () => {
    const sim = simOf(flatMap({ spawn: 2, chasers: [8] }))
    const [c] = chasers(sim)
    // Drop Pip onto the chaser's top from above.
    sim.player = createPlayer(c!.x, c!.y - 20, 14)
    sim.player.vy = 1
    sim.player.grounded = false
    for (let i = 0; i < 40 && sim.deaths === 0; i++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(1)
    expect(chasers(sim)[0]!.dead).toBe(false)
  })

  it('a sliding shell does nothing to him', () => {
    const map = parseLevel(flatMap({ chasers: [8] }))
    const field = createEnemyField()
    const chaser = createEnemy('royal-chaser', 10 * TILE, FLOOR * TILE - ROYAL_CHASER_H)
    const shell = createEnemy('steam-turtle', 7 * TILE, FLOOR * TILE - 16)
    shell.mode = 'sliding'
    shell.vx = 3
    field.enemies.push(chaser, shell)
    const player = { x: 30 * TILE, y: 0, w: 12, h: 14 }
    for (let i = 0; i < 30; i++) stepEnemies(field, player, 0, map, [], null, [], [], false, false, 0)
    expect(field.enemies.includes(chaser)).toBe(true)
    expect(chaser.dead).toBe(false)
  })
})

describe('restart or death (rule 8)', () => {
  it('puts him back at his start, after Pip, standing 30 frames', () => {
    const sim = simOf(flatMap({ spawn: 2, chasers: [10] }))
    const [c] = chasers(sim)
    const start = c!.baseX
    // Bring him off his start, then respawn Pip (a death or a room restart).
    placePip(sim, 25 * TILE)
    for (let i = 0; i < 30; i++) stepSim(sim, STILL)
    expect(c!.x).toBeGreaterThan(start + 10)
    expect(sim.deaths).toBe(0)
    respawnPlayer(sim)
    expect(c!.x).toBe(start)
    expect(c!.chaserPrey).toBe('pip')
    expect(c!.chaserState).toBe('stand')
    // Pip stands in his room, a few tiles off: the chaser stands still for 30 frames.
    placePip(sim, 15 * TILE)
    for (let i = 0; i < ROYAL_CHASER_STAND_F; i++) {
      stepSim(sim, STILL)
      expect(c!.x, `stand frame ${i}`).toBe(start)
      expect(c!.chaserLook).toBe('stand')
    }
    // Then he comes.
    stepSim(sim, STILL)
    expect(c!.x).toBeGreaterThan(start)
  })
})

describe('state keys and copies of the chaser fields', () => {
  it('a copied sim has its own chaser, and the state key tells two chaser states apart', () => {
    const sim = simOf(flatMap({ spawn: 2, chasers: [10], shelf: { from: 1, to: 38 } }))
    placePip(sim, 20 * TILE, { shelf: true })
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    const copy = cloneSim(sim)
    const a = chasers(sim)[0]!
    const b = chasers(copy)[0]!
    expect(b).not.toBe(a)
    expect(b).toMatchObject({ chaserState: a.chaserState, chaserTimer: a.chaserTimer, chaserPrey: a.chaserPrey, chaserWay: a.chaserWay })
    const key = stateKey(sim)
    expect(stateKey(copy)).toBe(key)
    b.chaserState = 'turn'
    b.chaserTimer = 3
    expect(stateKey(copy)).not.toBe(key)
    expect(a.chaserState).not.toBe('turn')
  })
})

describe('the plate (rule 9)', () => {
  it('presses only while he stands still on it: rolling over it leaves the door shut', () => {
    const rows = flatMap({ spawn: 2, chasers: [20], plate: 14, shelf: { from: 1, to: 38 } })
    const rules = { echoRooms: [room(1, 5)] }
    const sim = simOf(rows, rules)
    const [c] = chasers(sim)
    const plate = sim.switches.switches[0]!
    // Pip stands on the shelf at col 6 (left of the plate): the chaser rolls left across the plate.
    placePip(sim, 6 * TILE, { shelf: true })
    let sawOverlap = false
    for (let i = 0; i < 200; i++) {
      stepSim(sim, STILL)
      if (c!.x + c!.w > plate.x && c!.x < plate.x + plate.w) {
        sawOverlap = true
        expect(c!.chaserWay, `frame ${i} moving over the plate`).not.toBe(0)
        const p = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
        expect(switchPressed(plate, p, sim.field.echoes, sim.enemies.enemies), `frame ${i}`).toBe(false)
      }
    }
    expect(sawOverlap).toBe(true)
    expect(c!.x + c!.w / 2).toBeCloseTo(6 * TILE + PLAYER_W / 2, 5)
  })

  it('presses once he stands still on it: his prey over the plate holds him there', () => {
    const rows = flatMap({ spawn: 2, chasers: [20], plate: 14, shelf: { from: 12, to: 16 } })
    const rules = { echoRooms: [room(1, 5)] }
    const sim = simOf(rows, rules)
    const [c] = chasers(sim)
    const plate = sim.switches.switches[0]!
    // Pip stands on the shelf above col 14, so the chaser stops on the plate under him.
    placePip(sim, 14 * TILE, { shelf: true })
    let pressed = false
    for (let i = 0; i < 200; i++) {
      keepOnShelf(sim, 14 * TILE)
      stepSim(sim, STILL)
      const p = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
      const down = switchPressed(plate, p, sim.field.echoes, sim.enemies.enemies)
      if (down) {
        expect(c!.chaserWay).toBe(0)
        pressed = true
      }
    }
    expect(pressed).toBe(true)
    expect(c!.x + c!.w / 2).toBeCloseTo(14 * TILE + PLAYER_W / 2, 5)
  })
})
