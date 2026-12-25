// What level 5-4 needs from the engine (5-4 § 6 points 1, 3 and 5): the ghost's behaviour per room
// (moving, the run key's rule and the warp, read in the places that read the level's own rules), the
// enemies of a room coming back at its restart and its death and when its lamp is lit again, and the
// sign picture "drifts".

import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../physics/player.ts'
import { SPRINT_MAX, TILE, WALK_MAX } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { placeEcho, WARP_HOLD_F } from '../echo/echo.ts'
import { NO_ASSISTS } from './assists.ts'
import type { EchoRoomRule } from './echo-rooms.ts'
import { anyRoomWarp, roomMomentumEcho, roomWarp } from './echo-rooms.ts'
import { createSim, respawnPlayer, simRoomMomentumEcho, simRoomWarp, stepSim, warpReady, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const RIGHT: SimInput = { ...IDLE, right: true }
const SPRINT_RIGHT: SimInput = { ...RIGHT, sprint: true }
/** A 40 x 12 flat map: open rows 0..6, a standing row 7, floor row 8 and solid rows below. */
function flatRows(): string[][] {
  const rows = Array.from({ length: 12 }, () => Array.from({ length: 40 }, () => '.'))
  for (let c = 1; c < 39; c++) for (let r = 8; r < 12; r++) rows[r]![c] = '#'
  for (let r = 0; r < 12; r++) {
    rows[r]![0] = '#'
    rows[r]![39] = '#'
  }
  return rows
}

/** A flat room 40 tiles wide: spawn col 2, checkpoint col 20, goal col 37, floor row 8. */
const FLAT = (() => {
  const rows = flatRows()
  rows[7]![2] = 'S'
  rows[7]![20] = 'C'
  rows[7]![37] = 'F'
  return parseLevel(rows.map((r) => r.join('')))
})()

/** A flat lamp room with one Royal Beetle at `beetleCol` (spawn col 2, goal col 37, floor row 8). */
function flatWithBeetle(beetleCol: number): ReturnType<typeof parseLevel> {
  const rows = flatRows()
  rows[7]![2] = 'S'
  rows[7]![37] = 'F'
  rows[7]![beetleCol] = 'y'
  return parseLevel(rows.map((r) => r.join('')))
}

/** A flat map with a Mirror-Slime at `slimeCol` (spawn col 2, goal col 37, floor row 8). */
function flatWithSlime(slimeCol: number): ReturnType<typeof parseLevel> {
  const rows = flatRows()
  rows[7]![2] = 'S'
  rows[7]![37] = 'F'
  rows[7]![slimeCol] = 'M'
  return parseLevel(rows.map((r) => r.join('')))
}

/** The lamp room rule for one room: the lamp at col 5, the whole map won, enemies back if asked. */
function lampRoom(extra: Partial<EchoRoomRule> = {}): EchoRoomRule {
  return {
    echoes: 1,
    picture: 'stands',
    sign: { col: 1, row: 1 },
    won: [{ col: 0, row: 0, cols: 40, rows: 12 }],
    lamp: { col: 5, row: 8 },
    ...extra,
  }
}

/** The two rooms of FLAT, each with one Echo in hand and no lamp. */
function flatRooms(extra0: Partial<EchoRoomRule> = {}, extra1: Partial<EchoRoomRule> = {}): EchoRoomRule[] {
  return [
    { echoes: 1, picture: 'stands', sign: { col: 0, row: 7 }, won: [{ col: 0, row: 0, cols: 20, rows: 12 }], ...extra0 },
    { echoes: 1, picture: 'stands', sign: { col: 18, row: 7 }, won: [{ col: 20, row: 0, cols: 20, rows: 12 }], ...extra1 },
  ]
}

/** Jump right while sprinting, press Echo in the air, and return the Echo's own horizontal speed. */
function placeWhileRunning(sim: SimState, sprint: boolean, releaseBefore = 0): { vx: number | undefined; vxAtPress: number } {
  for (let f = 0; f < 14; f++) stepSim(sim, sprint ? SPRINT_RIGHT : RIGHT)
  // Optionally let the run key go for a few frames so Pip slows but is still faster than a walk.
  for (let f = 0; f < releaseBefore; f++) stepSim(sim, RIGHT)
  stepSim(sim, { ...RIGHT, sprint: sprint && releaseBefore === 0, jump: true, jumpPressed: true })
  const vxAtPress = sim.player.vx
  stepSim(sim, { ...RIGHT, sprint: sprint && releaseBefore === 0, jump: true, echoPressed: true })
  const echo = sim.field.echoes[0]
  return { vx: echo?.vx, vxAtPress }
}

/** Seed one Echo at (x, y) through the real placement path. */
function seedEcho(sim: SimState, x: number, y: number): void {
  expect(placeEcho(sim.field, { x, y, w: 12, h: 16 }, sim.map)).toBe(true)
}

/** Claim the first checkpoint by walking into its column. */
function claimFirstCheckpoint(sim: SimState): void {
  sim.player.x = 20 * TILE
  sim.player.y = 8 * TILE - sim.player.h
  sim.player.grounded = true
  stepSim(sim, IDLE)
}

describe('the ghost’s behaviour per room (5-4 § 6 point 1)', () => {
  it('a room turns the momentum Echo on in a level without it, and off in a level with it', () => {
    // Level has no momentum Echo; room 0 declares it: the Echo placed while running keeps Pip's speed.
    const on = createSim(FLAT, NO_ASSISTS, { echoRooms: flatRooms({ momentumEcho: true }) })
    expect(simRoomMomentumEcho(on)).toBe(true)
    const placedOn = placeWhileRunning(on, true)
    expect(placedOn.vx).toBeCloseTo(Math.min(SPRINT_MAX, placedOn.vxAtPress), 5)
    expect(placedOn.vx).toBeGreaterThan(WALK_MAX)

    // Level has it; room 0 declares false: the same placement leaves a standing Echo.
    const off = createSim(FLAT, NO_ASSISTS, { momentumEcho: true, echoRooms: flatRooms({ momentumEcho: false }) })
    expect(simRoomMomentumEcho(off)).toBe(false)
    const placedOff = placeWhileRunning(off, true)
    expect(placedOff.vx).toBeUndefined()
    expect(placedOff.vxAtPress).toBeGreaterThan(WALK_MAX)
    // Room 1 declares nothing: it falls back to the level's rule and moves again.
    claimFirstCheckpoint(off)
    expect(off.echoRoom).toBe(1)
    expect(simRoomMomentumEcho(off)).toBe(true)
  })

  it('a room declares the run key’s rule: without the key the Echo goes at a walk at most', () => {
    // Level has the momentum Echo; room 0 adds the run key's rule.
    const byKey = createSim(FLAT, NO_ASSISTS, { echoRooms: flatRooms({ momentumEcho: true, echoByRunKey: true }) })
    // Let the run key go for 2 frames before pressing: Pip is still faster than a walk, yet the Echo is capped at WALK_MAX.
    const released = placeWhileRunning(byKey, true, 2)
    expect(released.vxAtPress).toBeGreaterThan(WALK_MAX)
    expect(released.vx).toBeCloseTo(WALK_MAX, 5)

    // The same room without the rule keeps Pip's speed, up to a sprint.
    const plain = createSim(FLAT, NO_ASSISTS, { echoRooms: flatRooms({ momentumEcho: true }) })
    const fast = placeWhileRunning(plain, true, 2)
    expect(fast.vxAtPress).toBeGreaterThan(WALK_MAX)
    expect(fast.vx).toBeCloseTo(Math.min(SPRINT_MAX, fast.vxAtPress), 5)

    // With the run key held at the press, the rule keeps Pip's sprint speed.
    const held = placeWhileRunning(createSim(FLAT, NO_ASSISTS, { echoRooms: flatRooms({ momentumEcho: true, echoByRunKey: true }) }), true)
    expect(held.vx).toBeCloseTo(Math.min(SPRINT_MAX, held.vxAtPress), 5)
    expect(held.vx).toBeGreaterThan(WALK_MAX)
  })

  it('a room caps the run-key Echo’s speed: a slower ghost at three quarters of a sprint, and never above SPRINT_MAX', () => {
    // A flat map with its checkpoint at col 36: 120 frames of sprint stay in room 0 (the P-meter fills
    // after 56 frames at RUN_MAX, so Pip reaches SPRINT_MAX before the jump).
    const rows = flatRows()
    rows[7]![2] = 'S'
    rows[7]![36] = 'C'
    rows[7]![38] = 'F'
    const LONG = parseLevel(rows.map((r) => r.join('')))
    // Sprint 120 frames, jump and press Echo in the air; optionally let the run key go two frames first.
    const atSprint = (rooms: readonly EchoRoomRule[], hold: boolean) => {
      const sim = createSim(LONG, NO_ASSISTS, { echoRooms: rooms })
      for (let f = 0; f < 120; f++) stepSim(sim, SPRINT_RIGHT)
      if (!hold) for (let f = 0; f < 2; f++) stepSim(sim, RIGHT)
      stepSim(sim, { ...RIGHT, sprint: hold, jump: true, jumpPressed: true })
      const vxAtPress = sim.player.vx
      stepSim(sim, { ...RIGHT, sprint: hold, jump: true, echoPressed: true })
      return { vxAtPress, vx: sim.field.echoes[0]?.vx, room: sim.echoRoom }
    }
    // 5-4 step 2: the run key held places a ghost at 2.25 px/f, slower than Pip's sprint.
    const slow = atSprint(flatRooms({ momentumEcho: true, echoByRunKey: true, echoRunSpeed: 2.25 }), true)
    expect(slow.room).toBe(0)
    expect(slow.vxAtPress).toBeCloseTo(SPRINT_MAX, 5)
    expect(slow.vx).toBeCloseTo(2.25, 5)
    // The run key let go still goes at a walk at most.
    const walk = atSprint(flatRooms({ momentumEcho: true, echoByRunKey: true, echoRunSpeed: 2.25 }), false)
    expect(walk.vxAtPress).toBeGreaterThan(WALK_MAX)
    expect(walk.vx).toBeCloseTo(WALK_MAX, 5)
    // A cap above a sprint is clamped: the ghost is never faster than SPRINT_MAX.
    const capped = atSprint(flatRooms({ momentumEcho: true, echoByRunKey: true, echoRunSpeed: 9 }), true)
    expect(capped.vx).toBeCloseTo(SPRINT_MAX, 5)
    // Without the run-key rule the room's cap does not slow a plain momentum Echo.
    const plain = atSprint(flatRooms({ momentumEcho: true, echoRunSpeed: 2.25 }), true)
    expect(plain.vx).toBeCloseTo(Math.min(SPRINT_MAX, plain.vxAtPress), 5)
  })

  it('a room declares the warp: it works from the flag that starts the room and not before or after', () => {
    // Level without the warp; room 0 declares it, room 1 turns it off.
    const sim = createSim(FLAT, NO_ASSISTS, { echoRooms: flatRooms({ warp: true }, { warp: false }) })
    expect(simRoomWarp(sim)).toBe(true)
    expect(anyRoomWarp(sim.rules.echoRooms, sim.rules.warp)).toBe(true)
    seedEcho(sim, 200, 40)
    for (let i = 0; i < 30; i++) stepSim(sim, IDLE)
    expect(warpReady(sim)).toBe(true)
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    expect(sim.warpFired).toBe(true)
    expect(sim.field.echoes).toHaveLength(0)

    // Room 1 declares the warp off: the same hold does nothing there.
    claimFirstCheckpoint(sim)
    expect(sim.echoRoom).toBe(1)
    expect(simRoomWarp(sim)).toBe(false)
    seedEcho(sim, 400, 40)
    for (let i = 0; i < 30; i++) stepSim(sim, IDLE)
    expect(warpReady(sim)).toBe(false)
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    expect(sim.warpFired).toBe(false)
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('a room without its own warp follows the level, and the helpers read the same fallback', () => {
    const levelOn = createSim(FLAT, NO_ASSISTS, { warp: true, echoRooms: flatRooms() })
    expect(simRoomWarp(levelOn)).toBe(true)
    claimFirstCheckpoint(levelOn)
    expect(simRoomWarp(levelOn)).toBe(true)
    const levelOff = createSim(FLAT, NO_ASSISTS, { echoRooms: flatRooms() })
    expect(simRoomWarp(levelOff)).toBe(false)
    expect(roomWarp(undefined, 0, true)).toBe(true)
    expect(roomWarp(flatRooms({ warp: false }), 0, true)).toBe(false)
    expect(anyRoomWarp(flatRooms({ warp: true }), undefined)).toBe(true)
    expect(roomMomentumEcho(flatRooms({ momentumEcho: false }), 0, true)).toBe(false)
  })
})

/** Walk to the lamp at col 5 and take its ghost. */
function takeLamp(sim: SimState): void {
  for (let f = 0; f < 200 && sim.lampGhost !== 'carried'; f++) stepSim(sim, RIGHT)
  expect(sim.lampGhost).toBe('carried')
}

/** Jump straight up, leave the carried ghost as an Echo, and land. */
function leaveGhostInTheAir(sim: SimState): void {
  stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
  for (let f = 0; f < 8; f++) stepSim(sim, { ...IDLE, jump: true })
  stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
  expect(sim.field.echoes).toHaveLength(1)
  expect(sim.lampGhost).toBe('out')
  for (let f = 0; f < 80 && !sim.player.grounded; f++) stepSim(sim, IDLE)
}

/** Drop Pip onto the Royal Beetle from just above it through the real step; true once it is stomped. */
function stompBeetle(sim: SimState): boolean {
  const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')
  if (beetle === undefined) return false
  sim.player.x = beetle.x + 2
  sim.player.y = beetle.y - sim.player.h - 1
  sim.player.vx = 0
  sim.player.vy = 1
  sim.player.grounded = false
  stepSim(sim, IDLE)
  for (let f = 0; f < 40 && !sim.player.grounded; f++) stepSim(sim, IDLE)
  return !sim.enemies.enemies.some((e) => e.kind === 'royal-beetle')
}

describe('the enemies of a room come back (5-4 § 6 point 3, § 10 point 1)', () => {
  it('a stomped beetle comes back at its start cell as soon as the lamp is lit again', () => {
    const sim = createSim(flatWithBeetle(18), NO_ASSISTS, { echoRooms: [lampRoom({ enemiesReturn: true })] })
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')!
    const home = { x: beetle.baseX, y: beetle.baseY }
    expect(home).toEqual({ x: 18 * TILE, y: 7 * TILE })
    takeLamp(sim)
    expect(stompBeetle(sim), 'the beetle was stomped').toBe(true)
    // Leave the ghost in the air and wait for it to fade: the ghost flies home and the lamp is lit again.
    for (let f = 0; f < 120 && sim.player.x < 8 * TILE; f++) stepSim(sim, RIGHT)
    leaveGhostInTheAir(sim)
    for (let f = 0; f < 300 && sim.lampGhost !== 'home'; f++) stepSim(sim, IDLE)
    expect(sim.lampGhost).toBe('home')
    const back = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')
    expect(back, 'the beetle is back at its start cell').toBeDefined()
    expect([back!.baseX, back!.baseY, back!.x, back!.y, back!.royalState]).toEqual([home.x, home.y, home.x, home.y, 'walk'])
  })

  it('without the room’s flag a stomped beetle stays gone (5-1 keeps its killed beetle dead)', () => {
    const sim = createSim(flatWithBeetle(18), NO_ASSISTS, { echoRooms: [lampRoom()] })
    takeLamp(sim)
    expect(stompBeetle(sim), 'the beetle was stomped').toBe(true)
    for (let f = 0; f < 120 && sim.player.x < 8 * TILE; f++) stepSim(sim, RIGHT)
    leaveGhostInTheAir(sim)
    for (let f = 0; f < 300 && sim.lampGhost !== 'home'; f++) stepSim(sim, IDLE)
    expect(sim.lampGhost).toBe('home')
    expect(sim.enemies.enemies.some((e) => e.kind === 'royal-beetle')).toBe(false)
  })

  it('at a death the room’s enemies are back at their start cells', () => {
    const sim = createSim(flatWithBeetle(18), NO_ASSISTS, { echoRooms: [lampRoom({ enemiesReturn: true })] })
    takeLamp(sim)
    expect(stompBeetle(sim), 'the beetle was stomped').toBe(true)
    // A pit death through the real step: below the map the respawn puts him back at the spawn.
    sim.player.y = sim.map.rows * TILE + 10
    stepSim(sim, IDLE)
    expect(sim.deaths).toBe(1)
    const back = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')
    expect(back, 'the beetle is back at its start cell').toBeDefined()
    expect([back!.x, back!.y, back!.royalState]).toEqual([18 * TILE, 7 * TILE, 'walk'])
  })

  it('at a restart of a limited room the enemies are back too', () => {
    // A room without a lamp, one Echo: spending it outside the won place restarts the room.
    const rows = flatRows()
    rows[7]![2] = 'S'
    rows[7]![37] = 'F'
    rows[7]![18] = 'y'
    const map = parseLevel(rows.map((r) => r.join('')))
    const rooms: EchoRoomRule[] = [
      { echoes: 1, picture: 'stands', sign: { col: 0, row: 7 }, won: [{ col: 35, row: 0, cols: 5, rows: 12 }], enemiesReturn: true },
    ]
    const sim = createSim(map, NO_ASSISTS, { echoRooms: rooms })
    expect(stompBeetle(sim), 'the beetle was stomped').toBe(true)
    // Spend the one Echo on the floor, far from the won place: after the grace the room restarts.
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    for (let f = 0; f < 400 && sim.roomRestarts === 0; f++) stepSim(sim, IDLE)
    expect(sim.roomRestarts).toBe(1)
    const back = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')
    expect(back, 'the beetle is back at its start cell').toBeDefined()
    expect([back!.x, back!.y]).toEqual([18 * TILE, 7 * TILE])
  })

  it('a Mirror-Slime that leapt away is back at its nest after a death', () => {
    const map = flatWithSlime(5)
    const rooms: EchoRoomRule[] = [
      { echoes: 1, picture: 'warps', sign: { col: 0, row: 7 }, won: [{ col: 35, row: 0, cols: 5, rows: 12 }], warp: true, enemiesReturn: true },
    ]
    const sim = createSim(map, NO_ASSISTS, { echoRooms: rooms })
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
    const home = { x: slime.baseX, y: slime.baseY }
    // Warp away from a spot within the slime's reach: it leaps to where Pip stood.
    seedEcho(sim, 160, 100)
    sim.player.x = 7 * TILE
    sim.player.y = 8 * TILE - sim.player.h
    sim.player.grounded = true
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    expect(sim.warpFired).toBe(true)
    for (let f = 0; f < 120; f++) stepSim(sim, IDLE)
    expect(slime.x, 'the slime left its nest').not.toBe(home.x)
    respawnPlayer(sim)
    const back = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
    expect([back.baseX, back.baseY, back.x, back.y, back.slimeState]).toEqual([home.x, home.y, home.x, home.y, 'rest'])
  })
})
